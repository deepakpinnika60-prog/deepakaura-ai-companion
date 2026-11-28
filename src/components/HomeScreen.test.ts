import { describe, expect, it } from "vitest";
import { greetingFor } from "./HomeScreen";

describe("home greeting", () => {
  it("says good morning before noon", () => expect(greetingFor(9)).toBe("Good morning"));
  it("says good afternoon from noon to 5pm", () => expect(greetingFor(14)).toBe("Good afternoon"));
  it("says good evening from 5pm", () => expect(greetingFor(20)).toBe("Good evening"));
  it("says up late after midnight", () => expect(greetingFor(2)).toBe("Up late"));
});
