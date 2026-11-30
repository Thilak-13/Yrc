import { describe, expect, it } from "vitest";
import { formatEventDates, formatISTDate, formatISTWindow, fromISTInput, toISTInput } from "./event-format";

describe("IST date helpers", () => {
  const opens = new Date("2026-12-10T00:00:00+05:30");

  it("formats in IST regardless of the server's time zone", () => {
    expect(formatISTDate(opens)).toBe("10 December 2026"); // 9 Dec 18:30 UTC
  });

  it("formats event date ranges", () => {
    expect(formatEventDates(new Date("2027-01-29T09:00:00+05:30"), new Date("2027-01-30T09:00:00+05:30"))).toBe("29–30 January 2027");
    expect(formatEventDates(new Date("2027-01-31T09:00:00+05:30"), new Date("2027-02-01T09:00:00+05:30"))).toBe("31 January – 1 February 2027");
    expect(formatEventDates(new Date("2027-01-29T09:00:00+05:30"), new Date("2027-01-29T21:00:00+05:30"))).toBe("29 January 2027");
  });

  it("round-trips datetime-local values as IST", () => {
    expect(toISTInput(opens)).toBe("2026-12-10T00:00");
    expect(fromISTInput("2026-12-10T00:00")?.toISOString()).toBe(opens.toISOString());
    expect(fromISTInput("2027-01-30T23:59")?.toISOString()).toBe("2027-01-30T18:29:00.000Z");
  });

  it("rejects anything that isn't a datetime-local value", () => {
    for (const bad of ["", "2026-12-10", "10/12/2026 00:00", "2026-13-40T99:99", "2026-12-10T00:00:00Z"]) expect(fromISTInput(bad)).toBeNull();
  });

  it("formats round windows, with one date when the window fits in a day", () => {
    expect(formatISTWindow(new Date("2027-01-29T14:30:00Z"), new Date("2027-01-29T16:30:00Z"))).toBe("29 Jan, 8:00 pm – 10:00 pm IST");
    expect(formatISTWindow(new Date("2026-12-09T18:30:00Z"), new Date("2027-01-20T18:29:59Z"))).toBe("10 Dec, 12:00 am – 20 Jan, 11:59 pm IST");
  });
});
