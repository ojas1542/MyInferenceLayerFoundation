// Intent: GitHub issue #2 - a reply in a thread holding a saved draft must
// answer the newest message that is not a draft, not the draft itself.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { gmail_v1 } from "@googleapis/gmail";
import { pickReplyTarget } from "./gmail.ts";

const ME = "Me <me@example.com>";
const ALICE = "Alice Smith <alice@example.com>";

// Shaped like a threads.get format=metadata answer.
function message(
  id: string,
  labelIds: string[],
  headers: Record<string, string>,
): gmail_v1.Schema$Message {
  return {
    id,
    threadId: "t1",
    labelIds,
    payload: {
      headers: Object.entries(headers).map(([name, value]) => ({ name, value })),
    },
  };
}

const inbound = message("m1", ["INBOX", "UNREAD"], {
  From: ALICE,
  To: ME,
  Subject: "Lunch Tuesday?",
  "Message-ID": "<alice-1@mail.example.com>",
});
const draft = message("m2", ["DRAFT"], {
  From: ME,
  To: ALICE,
  Subject: "Re: Lunch Tuesday?",
  "Message-ID": "<draft-2@mail.example.com>",
  References: "<alice-1@mail.example.com>",
});
const sent = message("m3", ["SENT"], {
  From: ME,
  To: ALICE,
  Subject: "Re: Lunch Tuesday?",
  "Message-ID": "<me-3@mail.example.com>",
  References: "<alice-1@mail.example.com>",
});

test("a trailing draft is skipped and Alice's message is answered", () => {
  const target = pickReplyTarget([inbound, draft], {});
  assert.equal(target.to, ALICE);
  assert.equal(target.subject, "Re: Lunch Tuesday?");
  assert.equal(target.inReplyTo, "<alice-1@mail.example.com>");
  assert.ok(target.references?.endsWith("<alice-1@mail.example.com>"));
  assert.ok(!target.references?.includes("draft-2"));
});

test("after the user's own sent reply, a trailing draft still goes to that reply's To", () => {
  const target = pickReplyTarget([inbound, sent, draft], {});
  assert.equal(target.to, ALICE);
  assert.equal(target.inReplyTo, "<me-3@mail.example.com>");
  assert.equal(
    target.references,
    "<alice-1@mail.example.com> <me-3@mail.example.com>",
  );
});

test("explicit to and subject win", () => {
  const target = pickReplyTarget([inbound, draft], {
    to: "bob@example.com",
    subject: "Other",
  });
  assert.equal(target.to, "bob@example.com");
  assert.equal(target.subject, "Other");
});

test("a thread with only drafts throws, pointing at send_draft or to and subject", () => {
  assert.throws(
    () => pickReplyTarget([draft], {}),
    /send_draft.*to and subject/,
  );
});

test("a drafts-only thread with explicit to and subject returns them, unthreaded", () => {
  const target = pickReplyTarget([draft], {
    to: "alice@example.com",
    subject: "Lunch Tuesday?",
  });
  assert.deepEqual(target, { to: "alice@example.com", subject: "Lunch Tuesday?" });
});
