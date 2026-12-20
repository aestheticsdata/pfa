import { DemoAccountFieldsDto } from "@contexts/identity/interface/dto/demo-account-fields.dto";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";

const errorsOf = (body: object) =>
  validateSync(plainToInstance(DemoAccountFieldsDto, body)).map((error) => error.property);

/** PFA-337 — every recipient field optional; a URL or email given must be one; lifetime 1 h to 6 months. */
describe("DemoAccountFieldsDto", () => {
  it("accepts an empty form, any subset, and null to clear a field", () => {
    expect(errorsOf({})).toEqual([]);
    expect(errorsOf({ label: "Acme" })).toEqual([]);
    expect(errorsOf({ recipientName: "Ada", notes: "via LinkedIn", contactEmail: "ada@acme.com" })).toEqual([]);
    expect(errorsOf({ linkedinUrl: null, contactEmail: null })).toEqual([]);
  });

  it("refuses a LinkedIn URL that is not one, and an email that is not one", () => {
    expect(errorsOf({ linkedinUrl: "linkedin ada" })).toEqual(["linkedinUrl"]);
    expect(errorsOf({ linkedinUrl: "javascript:alert(1)" })).toEqual(["linkedinUrl"]);
    expect(errorsOf({ contactEmail: "ada@" })).toEqual(["contactEmail"]);
    expect(errorsOf({ linkedinUrl: "https://www.linkedin.com/in/ada" })).toEqual([]);
  });

  it("takes a lifetime from 1 hour to 6 months, in whole hours", () => {
    expect(errorsOf({ lifetimeHours: 1 })).toEqual([]);
    expect(errorsOf({ lifetimeHours: 4320 })).toEqual([]);
    expect(errorsOf({ lifetimeHours: 0 })).toEqual(["lifetimeHours"]);
    expect(errorsOf({ lifetimeHours: 4321 })).toEqual(["lifetimeHours"]);
    expect(errorsOf({ lifetimeHours: 2.5 })).toEqual(["lifetimeHours"]);
  });

  it("caps each text at its column's width", () => {
    expect(errorsOf({ label: "x".repeat(81) })).toEqual(["label"]);
    expect(errorsOf({ notes: "x".repeat(1001) })).toEqual(["notes"]);
  });
});
