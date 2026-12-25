import { describe, expect, it } from "vitest";
import { isAllowedEmailDomain } from "../../backend/src/util/email-domain";

describe("isAllowedEmailDomain", () => {
  const allowedDomains = ["example.edu"];

  it("allows an email from an approved domain", () => {
    expect(isAllowedEmailDomain("student@example.edu", allowedDomains)).toBe(
      true,
    );
  });

  it("rejects an email from an unapproved domain", () => {
    expect(isAllowedEmailDomain("student@gmail.com", allowedDomains)).toBe(
      false,
    );
  });

  it("rejects look-alike domains", () => {
    expect(
      isAllowedEmailDomain("student@evil-example.edu", allowedDomains),
    ).toBe(false);
  });

  it("handles uppercase email domains", () => {
    expect(isAllowedEmailDomain("student@EXAMPLE.EDU", allowedDomains)).toBe(
      true,
    );
  });

  it("trims whitespace around the email and configured domains", () => {
    expect(
      isAllowedEmailDomain("  student@example.edu  ", [" example.edu "]),
    ).toBe(true);
  });

  it("rejects malformed emails", () => {
    expect(isAllowedEmailDomain("studentexample.edu", allowedDomains)).toBe(
      false,
    );
    expect(isAllowedEmailDomain("student@@example.edu", allowedDomains)).toBe(
      false,
    );
    expect(isAllowedEmailDomain("@example.edu", allowedDomains)).toBe(false);
    expect(isAllowedEmailDomain("student @example.edu", allowedDomains)).toBe(
      false,
    );
  });

  it("rejects all domains when the allowed list is empty", () => {
    expect(isAllowedEmailDomain("student@example.edu", [])).toBe(false);
  });

  it("does not automatically allow subdomains", () => {
    expect(
      isAllowedEmailDomain("student@mail.example.edu", allowedDomains),
    ).toBe(false);
  });
});
