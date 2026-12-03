"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Bone, Button, Card, Field, FormMessage, Spinner, buttonClass, inputClass } from "@/components/ui/form";
import { Toast } from "@/components/ui/toast";
import { createLead } from "../actions";
import { parseCapture, type CaptureState } from "../capture/actions";
import type { OptionsByList } from "../types";
import { LeadForm } from "./lead-form";

/** Placeholder shaped like the lead form, shown while the AI reads the profile. */
function ReviewSkeleton() {
  return (
    <Card title="2. Check and save">
      <div role="status" aria-live="polite" className="flex flex-col gap-6">
        <p className="flex items-center gap-2.5 text-sm text-body">
          <Spinner className="text-accent" />
          Reading the profile. This usually takes a few seconds.
        </p>
        {[8, 6].map((count, group) => (
          <div key={group} className="grid gap-4 sm:grid-cols-2">
            <Bone className="h-4 w-40 sm:col-span-2" />
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <Bone className="h-3 w-24" />
                <Bone className="h-10 w-full" />
              </div>
            ))}
          </div>
        ))}
        <div className="flex flex-col gap-2">
          <Bone className="h-3 w-32" />
          <Bone className="h-24 w-full" />
        </div>
        <Bone className="h-10 w-28 rounded-full" />
      </div>
    </Card>
  );
}

/** Seconds left until `retryAt` (epoch ms), ticking once a second. 0 when there is nothing to wait for. */
function useSecondsLeft(retryAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!retryAt) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= retryAt) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [retryAt]);
  return retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;
}

/**
 * New lead, step 1: paste a profile and parse it with AI, or go to the manual form.
 * While parsing, a skeleton replaces the paste box; then the filled form shows in its place.
 * If every AI fails, the paste box stays and a toast explains why, with Retry (only when retrying can work)
 * and Continue without AI (links and email from the paste, the rest by hand).
 */
export function CaptureFlow({ options, defaultFollowUp }: { options: OptionsByList; defaultFollowUp: string }) {
  const [state, formAction, pending] = useActionState<CaptureState, FormData>(parseCapture, {});
  const [profile, setProfile] = useState("");
  const [contact, setContact] = useState("");
  const [extra, setExtra] = useState("");
  // False after "Back to paste": the last draft stays in state but the paste box shows again.
  const [showReview, setShowReview] = useState(true);
  // Run numbers (state.run) where the user chose to go on without AI, or closed the error toast.
  const [fallbackRun, setFallbackRun] = useState<number>();
  const [dismissedRun, setDismissedRun] = useState<number>();
  const formRef = useRef<HTMLFormElement>(null);
  const aiError = state.aiError;
  const secondsLeft = useSecondsLeft(aiError?.retryAt);

  if (pending) return <ReviewSkeleton />;

  if (showReview && state.draft && (!aiError || fallbackRun === state.run)) {
    return (
      <Card
        title="2. Check and save"
        description="Fix anything the AI got wrong, then save."
        actions={
          <button
            type="button"
            onClick={() => setShowReview(false)}
            className={buttonClass("ghost", "rounded-full")}
          >
            Back to paste
          </button>
        }
      >
        <div className="mb-4 flex flex-col gap-2">
          {!!state.duplicates?.length && (
            <div className="rounded-md border border-accent px-3 py-2 text-sm text-foreground">
              Already in the CRM:{" "}
              {state.duplicates.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && ", "}
                  <Link href={`/crm/leads/${d.id}`} className="font-medium underline">
                    {d.name}
                    {d.business_name ? ` (${d.business_name})` : ""}
                  </Link>
                </span>
              ))}
              . Open that lead instead of saving a second one.
            </div>
          )}
          <p className="text-sm text-muted">
            {state.usedAi ? `Filled by ${state.aiProvider ?? "AI"}. Check it before saving.` : "Links and email filled from the paste. Fill the rest."}{" "}
            After saving, use Copy card on the lead page and paste it into the outreach chat.
          </p>
        </div>
        <LeadForm
          key={state.run}
          action={createLead}
          options={options}
          submitLabel="Save lead"
          defaultFollowUp={defaultFollowUp}
          initial={state.draft}
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {aiError && showReview && dismissedRun !== state.run && (
        <Toast
          title={aiError.title}
          message={aiError.message}
          onClose={() => setDismissedRun(state.run)}
          actions={
            <>
              {aiError.retryable && (
                <Button
                  type="button"
                  variant="primary"
                  disabled={secondsLeft > 0}
                  onClick={() => formRef.current?.requestSubmit()}
                  className="px-3 py-1.5 text-xs"
                >
                  {secondsLeft > 0 ? `Retry in ${secondsLeft}s` : "Retry"}
                </Button>
              )}
              <Button type="button" onClick={() => setFallbackRun(state.run)} className="px-3 py-1.5 text-xs">
                Continue without AI
              </Button>
            </>
          }
        />
      )}
      <Card title="1. Paste their profile" description="Only public profile text goes to the AI. Nothing is saved until you check it.">
        <form
          ref={formRef}
          action={formAction}
          onSubmit={() => {
            setShowReview(true);
            window.scrollTo({ top: 0 });
          }}
          className="flex flex-col gap-4"
        >
          <Field
            label="Profile"
            hint="On their LinkedIn profile: Ctrl+A, Ctrl+C, paste here. Instagram bio works too."
          >
            <textarea
              name="profile"
              rows={8}
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact info" hint="Open 'Contact info' on the profile, Ctrl+A, Ctrl+C, paste.">
              <textarea
                name="contact"
                rows={5}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Recent post or notes" hint="Optional. Helps the summary find hooks.">
              <textarea
                name="extra"
                rows={5}
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <FormMessage state={state} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" name="mode" value="ai" variant="primary" className="rounded-full px-5">
              Parse with AI
            </Button>
            <Link
              href="/crm/leads/new"
              className={buttonClass("secondary", "rounded-full px-5")}
            >
              Fill by hand
            </Link>
            <button
              type="button"
              onClick={() => {
                setProfile("");
                setContact("");
                setExtra("");
              }}
              className={buttonClass("ghost", "rounded-full")}
            >
              Clear
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
