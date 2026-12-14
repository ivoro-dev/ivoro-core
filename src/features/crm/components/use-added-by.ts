"use client";

import { useSyncExternalStore } from "react";
import type { AddedBy } from "@/lib/supabase/database.types";
import { ADDED_BY_KEY, parseAddedBy } from "../added-by";

const listeners = new Set<() => void>();
/** Holds the choice for this page load if the browser refuses localStorage. */
let unsaved: AddedBy | null = null;

function read(): AddedBy {
  if (unsaved) return unsaved;
  try {
    return parseAddedBy(localStorage.getItem(ADDED_BY_KEY));
  } catch {
    return "danish";
  }
}

export function saveAddedBy(value: AddedBy) {
  try {
    localStorage.setItem(ADDED_BY_KEY, value);
    unsaved = null;
  } catch {
    unsaved = value;
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify); // changes made in another tab
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

/** The saved person. Null on the server and during hydration, where localStorage can't be read. */
export function useSavedAddedBy(): AddedBy | null {
  return useSyncExternalStore<AddedBy | null>(subscribe, read, () => null);
}
