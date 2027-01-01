import { useEffect, useRef, useState } from "react";
import { createTranslator, type Locale } from "../i18n";

type Thread = {
    enabled: boolean;
    viewer?: string;
    cursor: string | null;
    comments: { id: string; text: string; quote: string | null; parentId?: string; author?: string; time: number; mine: boolean }[];
};

const button = "rounded-lg border border-input bg-secondary px-4 py-2 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
const link = "text-primary underline underline-offset-4 disabled:opacity-50";

export default function Comments({ articleId, locale }: { articleId: string; locale: Locale }) {
    const T = createTranslator(locale);
    const [thread, setThread] = useState<Thread>();
    const [draft, setDraft] = useState("");
    const composer = useRef<HTMLTextAreaElement>(null);
    const [reply, setReply] = useState<Thread["comments"][number]>();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const [error, setError] = useState("");

    async function load(cursor?: string, signal?: AbortSignal) {
        setBusy(true);
        setFailed(false);
        const query = new URLSearchParams({ slug: articleId });
        if (cursor) query.set("cursor", cursor);
        try {
            const response = await fetch("/api/comments?" + query, { signal });
            if (!response.ok) throw new Error();
            const next: Thread = await response.json();
            setThread(previous => cursor && previous
                ? { ...next, comments: [...previous.comments, ...next.comments] }
                : next);
        } catch {
            if (!signal?.aborted) setFailed(true);
        } finally {
            if (!signal?.aborted) setBusy(false);
        }
    }

    useEffect(() => {
        const controller = new AbortController();
        void load(undefined, controller.signal);
        return () => controller.abort();
    }, [articleId]);

    async function authenticate() {
        setBusy(true);
        setError("");
        try {
            const { createAuthClient } = await import("better-auth/client");
            const auth = createAuthClient();
            if (thread?.viewer) {
                const result = await auth.signOut();
                if (result.error) throw new Error();
                setDraft("");
                setReply(undefined);
                await load();
            } else {
                const result = await auth.signIn.social({
                    provider: "github",
                    callbackURL: location.pathname + "#comments",
                });
                if (result.error) throw new Error();
            }
        } catch {
            setError(T("目前無法登入留言。"));
        } finally {
            setBusy(false);
        }
    }

    async function save(id?: string) {
        if (busy || !thread?.viewer || (!id && !draft.trim())) return;
        if (id && !confirm(T("確定要刪除這則留言嗎？"))) return;
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/comments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(id ? { action: "delete", id } : { action: "post", slug: articleId, text: draft, parentId: reply?.id }),
            });
            if (response.status === 429) return setError(T("請等十秒再留言。"));
            if (response.status === 401) await load();
            if (!response.ok) throw new Error();
            if (id) {
                if (reply?.id === id) setReply(undefined);
                setThread({ ...thread, comments: thread.comments.filter(row => row.id !== id)
                    .map(row => row.parentId === id ? { ...row, quote: null } : row) });
            } else {
                setDraft("");
                setReply(undefined);
                await load();
            }
        } catch {
            setError(id ? T("無法刪除留言，請再試一次。") : T("無法送出留言，請再試一次。"));
        } finally {
            setBusy(false);
        }
    }

    const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    return <>
        <form onSubmit={event => { event.preventDefault(); void save(); }}>
            {reply && <div className="mb-3 flex items-start justify-between gap-4 text-sm text-muted-foreground">
                <blockquote className="border-l-2 border-input pl-3 [overflow-wrap:anywhere]">{reply.text.slice(0, 120)}</blockquote>
                <button type="button" className={link + " shrink-0"} onClick={() => setReply(undefined)}>{T("取消回覆")}</button>
            </div>}
            <textarea ref={composer} className="block w-full scroll-mt-36 resize-y rounded-lg border border-input bg-secondary p-3 focus:outline-primary"
                aria-label={T("留言")} placeholder={T("在這裡寫下你的留言…")} rows={4}
                disabled={!thread?.viewer || busy} maxLength={2000} value={draft}
                onChange={event => setDraft(event.target.value)} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="text-muted-foreground">
                    {thread?.viewer ? <>
                        {T("公開留言身分")} <strong>@{thread.viewer}</strong>{" · "}
                        <button type="button" className={link} disabled={busy} onClick={authenticate}>{T("登出")}</button>
                    </> : thread?.enabled ?
                        <button type="button" className={link} disabled={busy} onClick={authenticate}>{T("使用 GitHub 登入以留言")}</button>
                        : thread && T("目前無法登入留言。")}
                </div>
                <button className={button} disabled={busy || !thread?.viewer || !draft.trim()}>{T("送出")}</button>
            </div>
            {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
        </form>
        <div className="mt-5 border-t border-border text-muted-foreground" aria-busy={busy}>
            {thread?.comments.map(row => (
                <article key={row.id} className="border-b border-border py-4">
                    <header className="flex flex-wrap items-center gap-3 text-sm">
                        <strong className="text-foreground">{row.author ? "@" + row.author : T("讀者")}</strong>
                        <time dateTime={new Date(row.time).toISOString()}>{dates.format(row.time)}</time>
                        {thread.viewer && !row.parentId && <button className={link} disabled={busy} onClick={() => {
                            setReply(row);
                            composer.current?.focus();
                        }}>{T("回覆留言")}</button>}
                        {row.mine && <button className={link + " ml-auto"} disabled={busy} onClick={() => save(row.id)}>{T("刪除")}</button>}
                    </header>
                    {row.quote && <blockquote className="mt-2 border-l-2 border-input pl-3 [overflow-wrap:anywhere]">{row.quote}</blockquote>}
                    <p className="mt-2 whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">{row.text}</p>
                </article>
            ))}
            {failed ? <p role="alert" className="mt-4">{T("目前無法載入留言。")}{" "}
                <button className={link} onClick={() => load()}>{T("重試")}</button>
            </p> : !thread ? <p className="mt-4" role="status">{T("正在載入留言…")}</p>
                : thread.cursor ? <button className={button + " mt-4"} disabled={busy} onClick={() => load(thread.cursor!)}>{T("顯示更多留言")}</button>
                : !thread.comments.length && <p className="mt-4">{T("尚無留言。")}</p>}
        </div>
    </>;
}
