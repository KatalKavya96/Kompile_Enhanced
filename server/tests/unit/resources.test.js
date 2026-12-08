import { describe, expect, it } from "vitest";
import { safeUrl } from "../../src/controllers/resource.controller.js";

describe("resource links", () => {
  it("accept only http and https", () => {
    expect(safeUrl("https://leetcode.com/studyplan/top-interview-150/")).toBe("https://leetcode.com/studyplan/top-interview-150/");
    expect(safeUrl("http://example.com")).toBe("http://example.com/");
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,hi", "ftp://x.com", "/relative", "not a url", "", null, 42]) {
      expect(safeUrl(bad)).toBeNull();
    }
  });
});
