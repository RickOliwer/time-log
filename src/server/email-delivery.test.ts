import { describe, expect, it } from "vite-plus/test";

import { deliveryFor, isReservedAddress, sendGridErrorMessage } from "./email-delivery.ts";

describe("isReservedAddress", () => {
  it.each([
    "kund@timbank.test",
    "anna-123@kontakter.test",
    "x@sub.example",
    "x@nowhere.invalid",
    "x@localhost",
    "x@foo.localhost",
    "x@example.com",
    "x@mail.example.org",
    " KUND@TIMBANK.TEST ",
  ])("treats %j as a test address", (address) => {
    expect(isReservedAddress(address)).toBe(true);
  });

  it.each([
    "rick@capace.se",
    "anna@kund.se",
    "x@gmail.com",
    "x@testbolaget.se",
    "x@examples.com",
    "x@notexample.com",
    "x@test.se",
  ])("treats %j as a real address", (address) => {
    expect(isReservedAddress(address)).toBe(false);
  });
});

describe("deliveryFor", () => {
  it("sends to a real address when there is a key, locally and in production", () => {
    expect(deliveryFor({ to: "anna@kund.se", hasApiKey: true, production: false })).toBe("send");
    expect(deliveryFor({ to: "anna@kund.se", hasApiKey: true, production: true })).toBe("send");
  });

  it("never sends to a test address, even with a key", () => {
    expect(deliveryFor({ to: "kund@timbank.test", hasApiKey: true, production: false })).toBe(
      "log",
    );
    expect(deliveryFor({ to: "kund@timbank.test", hasApiKey: true, production: true })).toBe(
      "skip",
    );
  });

  it("only logs without a key locally, and is an error without one in production", () => {
    expect(deliveryFor({ to: "anna@kund.se", hasApiKey: false, production: false })).toBe("log");
    expect(deliveryFor({ to: "anna@kund.se", hasApiKey: false, production: true })).toBe(
      "missing-key",
    );
  });
});

describe("sendGridErrorMessage", () => {
  it("gives SendGrid's own explanation", () => {
    const error = Object.assign(new Error("Forbidden"), {
      response: {
        body: {
          errors: [
            {
              message:
                "The from address does not match a verified Sender Identity. Mail cannot be sent until this error is resolved.",
            },
          ],
        },
      },
    });

    expect(sendGridErrorMessage(error)).toContain("verified Sender Identity");
  });

  it("joins several messages, and falls back to the error's own message", () => {
    const several = { response: { body: { errors: [{ message: "a" }, { message: "b" }] } } };
    expect(sendGridErrorMessage(several)).toBe("a; b");
    expect(sendGridErrorMessage(new Error("Unauthorized"))).toBe("Unauthorized");
    expect(sendGridErrorMessage("odd")).toBe("Unknown error");
  });
});
