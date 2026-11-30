"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, FileArchive, Film, FolderGit2, Globe, Presentation, RefreshCw, Trash2, Upload } from "lucide-react";
import { attachUploadAction, removeUploadAction, requestUploadAction, saveSubmissionAction } from "@/app/dashboard/submissions/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatISTDateTime } from "@/lib/event-format";
import type { RepoCheckStatus } from "@/lib/submissions/github";
import { checkUpload, UPLOAD_KINDS, type UploadKind } from "@/lib/submissions/uploads";
import { cn } from "@/lib/utils";
import { RepoStatus } from "./repo-status";
import { useFocusFirstError, useWarnBeforeLeaving } from "@/lib/form-hooks";

type Fields = { repoUrl: string; liveDemoUrl: string; deckUrl: string; videoUrl: string; notes: string };

export type SubmissionFormProps = {
  roundId: string;
  closesLabel: string;
  storage: boolean;
  initial: Fields;
  files: Record<UploadKind, { viewUrl: string | null } | null>;
  repo: { url: string; status: RepoCheckStatus | null; sha: string | null; committedAt: Date | null } | null;
  saved: { at: Date; by: string | null } | null;
};

const NOTES_MAX = 2000;
const ICON: Record<UploadKind, typeof Film> = { deck: Presentation, video: Film, code: FileArchive };

/** PUT straight to storage with progress (fetch can't report upload progress). */
function putFile(url: string, file: File, headers: Record<string, string>, onProgress: (fraction: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`The upload was refused (${xhr.status}). Please try again.`)));
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(file);
  });
}

export function SubmissionForm({ roundId, closesLabel, storage, initial, files, repo, saved }: SubmissionFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Fields>(initial);
  const [baseline, setBaseline] = useState<Fields>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState<Partial<Record<UploadKind, number>>>({});
  const dirty = (Object.keys(values) as (keyof Fields)[]).some((k) => values[k].trim() !== baseline[k].trim());
  useFocusFirstError(errors);
  useWarnBeforeLeaving(dirty);
  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  function save(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    startTransition(async () => {
      const res = await saveSubmissionAction(roundId, values);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
        return;
      }
      setBaseline(values);
      toast.success("Entry saved. You can keep improving it until the deadline.");
      router.refresh();
    });
  }

  async function upload(kind: UploadKind, file: File) {
    const local = checkUpload(kind, file);
    if (!local.ok) return void toast.error(local.error);
    setProgress((p) => ({ ...p, [kind]: 0 }));
    try {
      const ticket = await requestUploadAction(roundId, kind, { name: file.name, type: file.type, size: file.size });
      if (!ticket.ok) throw new Error(ticket.error);
      await putFile(ticket.url, file, ticket.headers, (f) => setProgress((p) => ({ ...p, [kind]: f })));
      const res = await attachUploadAction(roundId, kind, ticket.key);
      if (!res.ok) throw new Error(res.error);
      toast.success(`${UPLOAD_KINDS[kind].label} uploaded.`);
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "The upload failed. Please try again.");
    } finally {
      setProgress((p) => {
        const next = { ...p };
        delete next[kind];
        return next;
      });
    }
  }

  async function remove(kind: UploadKind) {
    const res = await removeUploadAction(roundId, kind);
    if (!res.ok) return void toast.error(res.error);
    toast.success(`${UPLOAD_KINDS[kind].label} removed.`);
    router.refresh();
  }

  const showRepoStatus = repo && values.repoUrl.trim() === baseline.repoUrl.trim() && baseline.repoUrl.trim() !== "";

  return (
    <form onSubmit={save} className="grid gap-5" noValidate data-testid="submission-form">
      <section className="grid gap-3">
        <h4 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Code and demo</h4>
        <Row icon={FolderGit2} title="GitHub repository" hint="Public repository. After the deadline we record its latest commit for the judges.">
          <Input
            id="sub-repoUrl"
            value={values.repoUrl}
            onChange={set("repoUrl")}
            placeholder="https://github.com/your-team/project"
            className="h-10 bg-white"
            aria-invalid={!!errors.repoUrl}
            aria-describedby={errors.repoUrl ? "sub-repoUrl-error" : undefined}
            inputMode="url"
          />
          <FieldError id="sub-repoUrl-error" message={errors.repoUrl} />
          {showRepoStatus && <RepoStatus repoUrl={repo.url} status={repo.status} sha={repo.sha} committedAt={repo.committedAt} className="mt-2" />}
        </Row>
        <Row icon={Globe} title="Live demo" hint="Optional: a link the judges can open and try.">
          <Input id="sub-liveDemoUrl" value={values.liveDemoUrl} onChange={set("liveDemoUrl")} placeholder="https://" className="h-10 bg-white" aria-invalid={!!errors.liveDemoUrl} inputMode="url" />
          <FieldError message={errors.liveDemoUrl} />
        </Row>
      </section>

      <section className="grid gap-3">
        <h4 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Show your work</h4>
        <UploadRow kind="deck" storage={storage} file={files.deck} progress={progress.deck} onPick={upload} onRemove={remove}>
          <Input id="sub-deckUrl" value={values.deckUrl} onChange={set("deckUrl")} placeholder="…or paste a link (Google Drive, Canva, Slides)" className="h-10 bg-white" aria-invalid={!!errors.deckUrl} inputMode="url" />
          <FieldError message={errors.deckUrl} />
        </UploadRow>
        <UploadRow kind="video" storage={storage} file={files.video} progress={progress.video} onPick={upload} onRemove={remove}>
          <Input id="sub-videoUrl" value={values.videoUrl} onChange={set("videoUrl")} placeholder="…or paste a link (YouTube, Google Drive)" className="h-10 bg-white" aria-invalid={!!errors.videoUrl} inputMode="url" />
          <FieldError message={errors.videoUrl} />
        </UploadRow>
        {storage && <UploadRow kind="code" storage file={files.code} progress={progress.code} onPick={upload} onRemove={remove} />}
      </section>

      <section className="grid gap-2">
        <label htmlFor="sub-notes" className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
          Notes for the judges
        </label>
        <textarea
          id="sub-notes"
          value={values.notes}
          onChange={set("notes")}
          rows={4}
          maxLength={NOTES_MAX + 200}
          placeholder="Anything that helps: how to log in to the demo, what works, what's next."
          aria-invalid={!!errors.notes}
          className="w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
        />
        <div className="flex justify-between text-xs">
          <FieldError message={errors.notes} />
          <span className={cn("ml-auto tabular-nums", values.notes.length > NOTES_MAX ? "font-semibold text-destructive" : "text-muted-foreground")}>
            {values.notes.length.toLocaleString("en-IN")} / {NOTES_MAX.toLocaleString("en-IN")}
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-3 border-t border-dashed pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground" data-testid="saved-meta">
          {dirty ? (
            <span className="font-semibold text-amber-700">Unsaved changes</span>
          ) : saved ? (
            <>
              Saved {formatISTDateTime(saved.at)}
              {saved.by ? ` by ${saved.by}` : ""}
            </>
          ) : (
            "Not saved yet"
          )}
          <span className="block">Anyone on your team can edit this until {closesLabel}.</span>
        </p>
        <Button type="submit" size="lg" className="h-11 rounded-xl px-6 font-bold" disabled={pending || !dirty}>
          {pending ? "Saving…" : saved ? "Save changes" : "Save entry"}
        </Button>
      </div>
    </form>
  );
}

function FieldError({ message, id }: { message?: string; id?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs font-medium text-destructive" role="alert">
      {message}
    </p>
  );
}

function Row({ icon: Icon, title, hint, children }: { icon: typeof Film; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-secondary/40 p-3.5 ring-1 ring-black/[0.04] sm:p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-yrc-maroon shadow-xs ring-1 ring-black/5">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-yrc-ink">{title}</p>
        <p className="mb-2 text-xs text-muted-foreground">{hint}</p>
        {children}
      </div>
    </div>
  );
}

function UploadRow({
  kind,
  storage,
  file,
  progress,
  onPick,
  onRemove,
  children,
}: {
  kind: UploadKind;
  storage: boolean;
  file: { viewUrl: string | null } | null;
  progress: number | undefined;
  onPick: (kind: UploadKind, file: File) => void;
  onRemove: (kind: UploadKind) => Promise<void>;
  children?: React.ReactNode;
}) {
  const spec = UPLOAD_KINDS[kind];
  const Icon = ICON[kind];
  const input = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const uploading = progress !== undefined;
  const hint = storage ? `${spec.hint}${children ? ", or a link" : ""}` : "Paste a link. File uploads switch on once storage is set up.";

  return (
    <div className="flex gap-3 rounded-2xl bg-secondary/40 p-3.5 ring-1 ring-black/[0.04] sm:p-4" data-testid={`upload-${kind}`}>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-yrc-maroon shadow-xs ring-1 ring-black/5">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-yrc-ink">
              {spec.label}
              {file && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-800">Uploaded</span>}
            </p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
          {storage && (
            <div className="flex flex-wrap gap-1.5">
              {file?.viewUrl && (
                <a href={file.viewUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-semibold ring-1 ring-black/10 hover:bg-secondary">
                  <Eye className="size-3.5" aria-hidden /> View
                </a>
              )}
              <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" disabled={uploading} onClick={() => input.current?.click()}>
                {file ? <RefreshCw className="size-3.5" aria-hidden /> : <Upload className="size-3.5" aria-hidden />}
                {file ? "Replace" : `Upload ${Object.keys(spec.types)[0].toUpperCase()}`}
              </Button>
              {file && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn("h-8 gap-1.5", confirming ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:text-destructive")}
                  disabled={uploading}
                  onClick={() => {
                    if (!confirming) {
                      setConfirming(true);
                      setTimeout(() => setConfirming(false), 3500);
                      return;
                    }
                    setConfirming(false);
                    void onRemove(kind);
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden /> {confirming ? "Tap again to remove" : "Remove"}
                </Button>
              )}
              <input
                ref={input}
                type="file"
                accept={spec.accept}
                className="sr-only"
                tabIndex={-1}
                aria-label={`Choose a file for the ${spec.label.toLowerCase()}`}
                data-testid={`file-${kind}`}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) onPick(kind, f);
                }}
              />
            </div>
          )}
        </div>
        {uploading && (
          <div className="mt-2.5" role="progressbar" aria-label={`Uploading ${spec.label.toLowerCase()}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-2 overflow-hidden rounded-full bg-white ring-1 ring-black/5">
              <div className="h-full rounded-full bg-gradient-to-r from-yrc-crimson to-yrc-maroon transition-[width] duration-200" style={{ width: `${Math.max(4, progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-[11px] font-semibold text-muted-foreground">Uploading… {Math.round(progress * 100)}%</p>
          </div>
        )}
        {children && <div className="mt-2">{children}</div>}
      </div>
    </div>
  );
}

