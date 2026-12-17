import { describe, expect, it } from "vitest";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { bhutanDateKey, bhutanDayRange, bhutanTimeKey, formatDateTime, fromBhutanLocal } from "@/lib/time";
import { formatBhutanPhone, normalizeBhutanPhone } from "@/lib/phone";
import { formatOrderNo, isValidBakerySlug, orderPrefixFromName, slugify } from "@/lib/slug";
import { canTransition } from "@/lib/order-status";
import { can } from "@/lib/permissions";

describe("money (Nu.)", () => {
  it("formats chhetrum as Ngultrum", () => {
    expect(formatNu(125050)).toBe("Nu. 1,250.50");
    expect(formatNu(0)).toBe("Nu. 0.00");
    expect(formatNu(10000000)).toBe("Nu. 1,00,000.00");
    expect(formatNu(-500)).toBe("-Nu. 5.00");
  });
  it("parses user input safely", () => {
    expect(parseNu("1,250")).toBe(125000);
    expect(parseNu("Nu. 1,250.5")).toBe(125050);
    expect(parseNu("0.05")).toBe(5);
    expect(parseNu("12.345")).toBeNull();
    expect(parseNu("-5")).toBeNull();
    expect(parseNu("abc")).toBeNull();
    expect(toNuInput(125050)).toBe("1250.50");
  });
});

describe("Bhutan time (UTC+6)", () => {
  it("uses the Bhutan calendar date, not UTC", () => {
    // 20:00 UTC on 17 Dec is 02:00 on 18 Dec in Thimphu
    const d = new Date("2026-12-17T20:00:00Z");
    expect(bhutanDateKey(d)).toBe("2026-12-18");
    expect(bhutanTimeKey(d)).toBe("02:00");
    expect(formatDateTime(d)).toBe("Fri, 18 Dec 2026, 2:00 am");
  });
  it("converts local Bhutan date/time to UTC", () => {
    expect(fromBhutanLocal("2026-12-18", "14:30").toISOString()).toBe("2026-12-18T08:30:00.000Z");
  });
  it("gives the UTC range for a Bhutan day", () => {
    const { start, end } = bhutanDayRange("2026-12-18");
    expect(start.toISOString()).toBe("2026-12-17T18:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-18T18:00:00.000Z");
  });
});

describe("Bhutan phone numbers", () => {
  it("normalises mobiles and landlines", () => {
    expect(normalizeBhutanPhone("17123456")).toBe("+97517123456");
    expect(normalizeBhutanPhone("77 12 34 56")).toBe("+97577123456");
    expect(normalizeBhutanPhone("+975 17-123-456")).toBe("+97517123456");
    expect(normalizeBhutanPhone("0097517123456")).toBe("+97517123456");
    expect(normalizeBhutanPhone("02-322222")).toBe("+9752322222");
  });
  it("rejects invalid numbers", () => {
    expect(normalizeBhutanPhone("12345678")).toBeNull();
    expect(normalizeBhutanPhone("1712345")).toBeNull();
    expect(normalizeBhutanPhone("abc")).toBeNull();
  });
  it("formats for display", () => {
    expect(formatBhutanPhone("+97517123456")).toBe("17 12 34 56");
  });
});

describe("slugs and order numbers", () => {
  it("slugifies bakery names", () => {
    expect(slugify("Sweet Café & Bakery")).toBe("sweet-cafe-and-bakery");
    expect(isValidBakerySlug("sweet-cafe")).toBe(true);
    expect(isValidBakerySlug("admin")).toBe(false);
    expect(isValidBakerySlug("-bad")).toBe(false);
    expect(isValidBakerySlug("ab")).toBe(false);
  });
  it("builds order numbers", () => {
    expect(orderPrefixFromName("Sweet Cake House")).toBe("SCH");
    expect(orderPrefixFromName("Druk")).toBe("DRUK");
    expect(formatOrderNo("SCH", 42)).toBe("SCH-00042");
  });
});

describe("order workflow and permissions", () => {
  it("allows only valid status transitions", () => {
    expect(canTransition("pending", "confirmed")).toBe(true);
    expect(canTransition("pending", "completed")).toBe(false);
    expect(canTransition("completed", "cancelled")).toBe(false);
  });
  it("restricts roles", () => {
    expect(can("owner", "staff.manage")).toBe(true);
    expect(can("manager", "staff.manage")).toBe(false);
    expect(can("cashier", "payments.verify")).toBe(true);
    expect(can("baker", "payments.verify")).toBe(false);
  });
});
