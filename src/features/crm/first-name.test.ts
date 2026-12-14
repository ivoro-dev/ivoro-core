import assert from "node:assert/strict";
import { test } from "node:test";
import { firstName } from "./first-name";

test("takes the first word of a plain name", () => {
  assert.equal(firstName("Naomi Hall"), "Naomi");
  assert.equal(firstName("  Cher "), "Cher");
});

test("skips titles, with or without the dot", () => {
  for (const name of ["Dr. Naomi Hall", "dr Naomi Hall", "Prof. Dr. Naomi Hall", "Mrs. Naomi Hall", "Engr. Naomi"]) {
    assert.equal(firstName(name), "Naomi", name);
  }
});

test("never ends in a dot, so a sentence can add its own", () => {
  assert.equal(firstName("J. K. Rowling"), "J. K. Rowling");
  assert.equal(firstName("M. Ali Jr."), "M. Ali Jr");
  assert.equal(firstName("Dr."), "Dr");
});
