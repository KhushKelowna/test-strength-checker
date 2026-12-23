// Written by Claude for changes that no other test caught. Each test passed on this code and
// failed on a broken copy of it: https://github.com/KhushKelowna/test-strength-checker
import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.js";

describe("config.ts: changes that used to slip by", () => {
  it("REQ-DUP-005: a bug file on its own turns off the demo bugs", () => {
    expect(parseConfig({ BUG_FILE: "bugs.json" }).useDemoBugs).toBe(false);
  });

  it("REQ-API-001: accepts an https radar URL", () => {
    expect(parseConfig({ RADAR_URL: "https://radar.example.com" }).radarUrl).toBe("https://radar.example.com");
  });

  it("REQ-API-001: drops every trailing slash from the radar URL", () => {
    expect(parseConfig({ RADAR_URL: "http://localhost:3000///" }).radarUrl).toBe("http://localhost:3000");
  });
});
