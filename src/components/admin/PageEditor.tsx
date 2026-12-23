import { createContext, use, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
    ArrowDown,
    ArrowUp,
    ChevronLeft,
    CircleQuestionMark,
    Ellipsis,
    Image,
    LayoutGrid,
    Megaphone,
    Monitor,
    PanelTop,
    Pilcrow,
    Plus,
    Smartphone,
    Trash,
    Upload,
    X,
    type LucideIcon,
} from "lucide-react";
import { postJson } from "../../lib/admin/postJson";
import { uploadFiles } from "../../lib/admin/uploadFiles";
import {
    BLOCK_NAMES,
    blocksProblem,
    emptyBlock,
    isBadHref,
    type BlockType,
    type PageBlock,
    type PageLink,
} from "../../lib/pageBlocks";
import type { PageContent, PageRequest, PageResponse } from "../../pages/system-admin/api/pages/[slug]";

type Status = "draft" | "published" | "archived";
type BlockOf<T extends BlockType> = Extract<PageBlock, { type: T }>;
type Update<B> = (update: (block: B) => B) => void;

interface Props {
    slug: string;
    status: Status;
    live: PageContent;
    draft: (PageContent & { edited_at: number }) | null;
    revision: number;
}

const ICONS: Record<BlockType, LucideIcon> = {
    hero: PanelTop,
    text: Pilcrow,
    features: LayoutGrid,
    image: Image,
    faq: CircleQuestionMark,
    cta: Megaphone,
};
const TYPES = Object.keys(BLOCK_NAMES) as BlockType[];

// React keys and upload placeholders. A counter works everywhere, crypto.randomUUID needs HTTPS.
let lastId = 0;
const newId = () => String(++lastId);

/** Links clicked in the preview open in a new tab, so the preview stays on the page being edited. */
function openLinksOutside(event: MouseEvent) {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    const href = link?.getAttribute("href");
    if (!link || !href || href.startsWith("#")) return;
    event.preventDefault();
    window.open(new URL(href, link.baseURI).href, "_blank", "noopener");
}

const AUTOSAVE_DELAY = 800;

const keyed = (blocks: PageBlock[]) => blocks.map((block) => ({ key: newId(), block }));
// Only the editable fields, so a stored draft's edited_at doesn't count as a change.
const snapshotOf = ({ title, description, blocks }: PageContent) => JSON.stringify({ title, description, blocks });

/** Image uploads report here, so the editor waits for them before saving, publishing or leaving. */
const UploadTracker = createContext<(upload: Promise<unknown>) => void>(() => {});

type Outcome = { ok: true; result: PageResponse } | { ok: false; error: string };

export default function PageEditor(props: Props) {
    const { slug } = props;
    const start = props.draft ?? props.live;
    const [title, setTitle] = useState(start.title);
    const [description, setDescription] = useState(start.description);
    const [blocks, setBlocks] = useState(() => keyed(start.blocks));
    const [status, setStatus] = useState(props.status);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [actionError, setActionError] = useState("");
    const [inserting, setInserting] = useState<number | null>(null);
    const [view, setView] = useState<"edit" | "preview">("edit");
    const [mobile, setMobile] = useState(false);
    const [uploads, setUploads] = useState(0);

    function trackUpload(upload: Promise<unknown>) {
        setUploads((count) => count + 1);
        const done = () => setUploads((count) => count - 1);
        upload.then(done, done);
    }

    const content: PageContent = { title, description, blocks: blocks.map((item) => item.block) };
    const snapshot = snapshotOf(content);
    // What the server holds: the draft (saved) and the live page.
    const [saved, setSaved] = useState(() => snapshotOf(start));
    const [live, setLive] = useState(props.live);
    const liveSnapshot = snapshotOf(live);
    // The live page as of the last finished request, for requests queued behind a publish.
    const liveRef = useRef(live);
    const unsaved = snapshot !== saved;
    const changed = snapshot !== liveSnapshot;

    // Requests run one at a time. Each builds its body when it runs, so it sends the latest
    // revision and can skip itself if it's no longer needed.
    const queue = useRef(Promise.resolve());
    const revision = useRef(props.revision);
    const savedRef = useRef(saved);
    // Bumped when the editor is reset to the live page; saves queued before that are dropped.
    const generation = useRef(0);
    const leaving = useRef(false);
    const menu = useRef<HTMLDivElement>(null);

    /** after runs before the next queued request does, so that one sees what this one changed. */
    function request(body: () => PageRequest | null, after?: (result: PageResponse) => void) {
        return new Promise<Outcome | null>((resolve) => {
            queue.current = queue.current.then(async () => {
                const sent = body();
                if (!sent) return resolve(null);
                setSaving(true);
                try {
                    const result = await postJson<PageResponse>(`/system-admin/api/pages/${slug}`, sent);
                    if (result.base !== undefined) revision.current = result.base;
                    after?.(result);
                    resolve({ ok: true, result });
                } catch (caught) {
                    resolve({ ok: false, error: caught instanceof Error ? caught.message : String(caught) });
                } finally {
                    setSaving(false);
                }
            });
        });
    }

    function markSaved(next: string) {
        savedRef.current = next;
        setSaved(next);
    }

    async function save(draft: PageContent) {
        const sent = snapshotOf(draft);
        const queuedIn = generation.current;
        const outcome = await request(
            () =>
                sent === savedRef.current || queuedIn !== generation.current
                    ? null
                    : { intent: "save", base: revision.current, ...draft },
            () => markSaved(sent),
        );
        if (outcome) setSaveError(outcome.ok ? "" : outcome.error);
    }

    // Edits save on their own shortly after typing stops, once images have finished uploading.
    // Drafts never touch the live page. Rechecked whenever a save lands, in case the editor
    // went back to older content while it was in flight.
    useEffect(() => {
        if (snapshot === savedRef.current || uploads > 0) return;
        const draft = content;
        const timer = setTimeout(() => void save(draft), AUTOSAVE_DELAY);
        return () => clearTimeout(timer);
    }, [snapshot, saved, uploads]);

    async function act(body: () => PageRequest, after?: (result: PageResponse) => void) {
        menu.current?.hidePopover();
        const outcome = await request(body, after);
        if (!outcome) return null;
        setActionError(outcome.ok ? "" : outcome.error);
        return outcome.ok ? outcome.result : null;
    }

    async function publish() {
        const problem = uploads > 0
            ? "Wait for the images to finish uploading."
            : !title.trim()
              ? "The page needs a title."
              : blocksProblem(content.blocks);
        if (problem) {
            setActionError(problem);
            return;
        }
        const published = content;
        const result = await act(
            () => ({ intent: "publish", base: revision.current, ...published }),
            () => {
                liveRef.current = published;
                markSaved(snapshotOf(published));
            },
        );
        if (!result?.status) return;
        setSaveError("");
        refreshPreview();
        setLive(published);
        setStatus(result.status);
    }

    async function discard() {
        menu.current?.hidePopover();
        if (!window.confirm("Throw away the changes since the last publish?")) return;
        const result = await act(
            () => ({ intent: "discard", base: revision.current }),
            () => {
                generation.current++;
                markSaved(snapshotOf(liveRef.current));
            },
        );
        if (!result) return;
        const reset = liveRef.current;
        setSaveError("");
        setTitle(reset.title);
        setDescription(reset.description);
        setBlocks(keyed(reset.blocks));
    }

    async function changeStatus(intent: "unpublish" | "archive" | "republish") {
        const next = { unpublish: "draft", archive: "archived", republish: "published" } as const;
        if (!(await act(() => ({ intent })))) return;
        setStatus(next[intent]);
        refreshPreview();
    }

    async function remove() {
        menu.current?.hidePopover();
        if (!window.confirm("Delete this page for good?")) return;
        if (await act(() => ({ intent: "delete" }))) {
            leaving.current = true;
            window.location.assign("/system-admin/pages");
        }
    }

    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "s") {
            event.preventDefault();
            void save(content);
        }
    });
    const onBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
        if ((unsaved || saving || uploads > 0) && !leaving.current) event.preventDefault();
    });
    useEffect(() => {
        const keyDown = (event: KeyboardEvent) => onKeyDown(event);
        const beforeUnload = (event: BeforeUnloadEvent) => onBeforeUnload(event);
        window.addEventListener("keydown", keyDown);
        window.addEventListener("beforeunload", beforeUnload);
        return () => {
            window.removeEventListener("keydown", keyDown);
            window.removeEventListener("beforeunload", beforeUnload);
        };
    }, []);

    // The preview is the real page, re-rendered by the server shortly after each change.
    // Each render gets a fresh iframe: its first load replaces the history entry instead of
    // adding one, so the back button still leaves the editor.
    const previewForm = useRef<HTMLFormElement>(null);
    const frame = useRef<HTMLIFrameElement>(null);
    const previewScroll = useRef(0);
    const previewLoaded = useRef(false);
    const [previewKey, setPreviewKey] = useState(0);
    const firstPreview = useRef(true);
    useEffect(() => {
        if (firstPreview.current) {
            firstPreview.current = false;
            return;
        }
        const timer = setTimeout(refreshPreview, 400);
        return () => clearTimeout(timer);
    }, [snapshot]);
    function refreshPreview() {
        // Only a finished page has a scroll position worth keeping. Reading it throws if
        // the frame somehow ended up on another site; then the old position is kept.
        try {
            if (previewLoaded.current) previewScroll.current = frame.current?.contentWindow?.scrollY ?? 0;
        } catch {}
        previewLoaded.current = false;
        setPreviewKey((key) => key + 1);
    }
    useEffect(() => previewForm.current?.requestSubmit(), [previewKey]);

    // The hero headline follows the page title for as long as they match.
    function rename(next: string) {
        setBlocks((list) => {
            const index = list.findIndex((item) => item.block.type === "hero");
            const hero = list[index]?.block;
            if (hero?.type !== "hero" || hero.title !== title) return list;
            return list.with(index, { ...list[index], block: { ...hero, title: next } });
        });
        setTitle(next);
    }

    const updateBlock = (key: string, update: (block: PageBlock) => PageBlock) =>
        setBlocks((list) => list.map((item) => (item.key === key ? { key, block: update(item.block) } : item)));
    const moveBlock = (index: number, by: number) =>
        setBlocks((list) => {
            const next = [...list];
            const [item] = next.splice(index, 1);
            next.splice(index + by, 0, item);
            return next;
        });
    const removeBlock = (key: string, block: PageBlock) => {
        const untouched = JSON.stringify(block) === JSON.stringify(emptyBlock(block.type));
        if (untouched || window.confirm(`Remove this ${BLOCK_NAMES[block.type].toLowerCase()} block?`)) {
            setBlocks((list) => list.filter((item) => item.key !== key));
        }
    };
    const insertBlock = (index: number, type: BlockType) => {
        setBlocks((list) => list.toSpliced(index, 0, { key: newId(), block: emptyBlock(type) }));
        setInserting(null);
    };

    const liveUrl = `/en/pages/${slug}/`;
    const state = saveError && unsaved
        ? "Not saved"
        : saving || unsaved
          ? "Saving…"
          : status !== "draft" && changed
            ? "Unpublished changes"
            : "Saved";

    return (
        <UploadTracker value={trackUpload}>
            <header className="sticky top-0 z-20 -mx-5 mb-6 flex flex-wrap items-center gap-2 bg-background/85 px-5 py-3 backdrop-blur">
                <a href="/system-admin/pages" aria-label="All pages" className="admin-btn border-transparent px-2">
                    <ChevronLeft className="size-4" aria-hidden="true" />
                </a>
                <StatusBadge status={status} />
                <span className="text-sm opacity-60" aria-live="polite">
                    {state}
                </span>
                <div className="ml-auto flex items-center gap-2">
                    <div className="flex rounded-lg border border-gray-300/40 p-0.5 lg:hidden">
                        {(["edit", "preview"] as const).map((option) => (
                            <button
                                key={option}
                                type="button"
                                aria-pressed={view === option}
                                onClick={() => setView(option)}
                                className="cursor-pointer rounded-md px-3 py-1.5 text-sm capitalize aria-pressed:bg-gray-500/20 aria-pressed:font-semibold"
                            >
                                {option}
                            </button>
                        ))}
                    </div>
                    {(status === "draft" || changed) && (
                        <button type="button" className="admin-btn admin-btn-primary" onClick={() => void publish()}>
                            {status === "draft" ? "Publish" : "Publish changes"}
                        </button>
                    )}
                    <button type="button" className="admin-btn px-2" popoverTarget="page-menu" aria-label="More">
                        <Ellipsis className="size-4" aria-hidden="true" />
                    </button>
                    <div ref={menu} id="page-menu" popover="auto" className="admin-menu">
                        {status !== "draft" && (
                            <a href={liveUrl} target="_blank" rel="noreferrer">
                                View live
                            </a>
                        )}
                        {changed && (
                            <button type="button" onClick={() => void discard()}>
                                Discard changes
                            </button>
                        )}
                        {status === "archived" && (
                            <button type="button" onClick={() => void changeStatus("republish")}>
                                Republish
                            </button>
                        )}
                        {status === "published" && (
                            <button type="button" onClick={() => void changeStatus("archive")}>
                                Archive
                            </button>
                        )}
                        {status !== "draft" && (
                            <button type="button" onClick={() => void changeStatus("unpublish")}>
                                Unpublish
                            </button>
                        )}
                        <button type="button" className="text-red-600 dark:text-red-400" onClick={() => void remove()}>
                            Delete
                        </button>
                    </div>
                </div>
                {(actionError || saveError) && (
                    <p role="alert" className="admin-notice admin-notice-error basis-full">
                        {actionError || saveError}
                    </p>
                )}
            </header>

            <div className="grid gap-8 lg:grid-cols-2">
                <div className={view === "preview" ? "hidden lg:block" : ""}>
                    <input
                        value={title}
                        onChange={(event) => rename(event.target.value)}
                        placeholder="Untitled"
                        aria-label="Title"
                        className="w-full bg-transparent text-3xl font-bold outline-none"
                    />
                    <p className="mt-1 font-mono text-xs opacity-50">/pages/{slug}/</p>
                    <textarea
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="Description for search results and link previews"
                        aria-label="Description"
                        rows={1}
                        className="mt-3 w-full resize-none bg-transparent text-sm opacity-70 outline-none field-sizing-content focus:opacity-100"
                    />

                    <div className="mt-6 flex flex-col">
                        {blocks.map(({ key, block }, index) => (
                            <div key={key}>
                                <Inserter
                                    open={inserting === index}
                                    onOpen={() => setInserting(index)}
                                    onClose={() => setInserting(null)}
                                    onPick={(type) => insertBlock(index, type)}
                                />
                                <BlockCard
                                    block={block}
                                    first={index === 0}
                                    last={index === blocks.length - 1}
                                    slug={slug}
                                    onChange={(update) => updateBlock(key, update)}
                                    onMove={(by) => moveBlock(index, by)}
                                    onRemove={() => removeBlock(key, block)}
                                />
                            </div>
                        ))}
                        <div className="mt-4">
                            <Palette onPick={(type) => insertBlock(blocks.length, type)} />
                        </div>
                    </div>
                </div>

                <div className={view === "edit" ? "hidden lg:block" : ""}>
                    <div className="sticky top-20 flex h-[calc(100svh-6rem)] flex-col gap-2">
                        <div className="flex justify-end gap-1">
                            <IconButton label="Desktop" pressed={!mobile} onClick={() => setMobile(false)}>
                                <Monitor />
                            </IconButton>
                            <IconButton label="Phone" pressed={mobile} onClick={() => setMobile(true)}>
                                <Smartphone />
                            </IconButton>
                        </div>
                        <div className="flex-1 overflow-hidden rounded-2xl border border-gray-300/30">
                            <iframe
                                key={previewKey}
                                ref={frame}
                                name="page-preview"
                                title="Preview"
                                onLoad={() => {
                                    previewLoaded.current = true;
                                    try {
                                        const preview = frame.current?.contentWindow;
                                        preview?.scrollTo({ top: previewScroll.current, behavior: "instant" });
                                        preview?.document.addEventListener("click", openLinksOutside);
                                    } catch {
                                        // Another site's page: nothing to restore.
                                    }
                                }}
                                className="mx-auto h-full transition-[width] duration-300"
                                style={{ width: mobile ? 390 : "100%" }}
                            />
                        </div>
                    </div>
                    <form
                        ref={previewForm}
                        method="post"
                        action={`/system-admin/pages/${slug}/preview`}
                        target="page-preview"
                        hidden
                    >
                        <input type="hidden" name="page" value={snapshot} />
                    </form>
                </div>
            </div>
        </UploadTracker>
    );
}

function StatusBadge({ status }: { status: Status }) {
    const colors = {
        published: "bg-green-500/15 text-green-700 dark:text-green-300",
        draft: "bg-gray-500/15 text-gray-700 dark:text-gray-300",
        archived: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    };
    return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors[status]}`}>{status}</span>;
}

function IconButton(props: {
    label: string;
    onClick: () => void;
    children: ReactNode;
    disabled?: boolean;
    pressed?: boolean;
}) {
    return (
        <button
            type="button"
            aria-label={props.label}
            title={props.label}
            aria-pressed={props.pressed}
            disabled={props.disabled}
            onClick={props.onClick}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg opacity-70 transition hover:bg-gray-500/15 hover:opacity-100 disabled:cursor-default disabled:opacity-20 disabled:hover:bg-transparent aria-pressed:bg-gray-500/20 aria-pressed:opacity-100 [&_svg]:size-4"
        >
            {props.children}
        </button>
    );
}

function Palette({ onPick }: { onPick: (type: BlockType) => void }) {
    return (
        <div className="flex flex-wrap justify-center gap-2">
            {TYPES.map((type) => {
                const Icon = ICONS[type];
                return (
                    <button key={type} type="button" className="admin-btn" onClick={() => onPick(type)}>
                        <Icon className="size-4" aria-hidden="true" /> {BLOCK_NAMES[type]}
                    </button>
                );
            })}
        </div>
    );
}

function Inserter(props: { open: boolean; onOpen: () => void; onClose: () => void; onPick: (type: BlockType) => void }) {
    if (props.open) {
        return (
            <div className="my-2 flex items-center gap-2 rounded-2xl border border-dashed border-gray-300/50 p-3">
                <Palette onPick={props.onPick} />
                <IconButton label="Cancel" onClick={props.onClose}>
                    <X />
                </IconButton>
            </div>
        );
    }
    return (
        <button
            type="button"
            aria-label="Add a block here"
            onClick={props.onOpen}
            className="group flex h-6 w-full cursor-pointer items-center gap-2 opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-40"
        >
            <span className="h-px flex-1 bg-current/20" />
            <Plus className="size-4" aria-hidden="true" />
            <span className="h-px flex-1 bg-current/20" />
        </button>
    );
}

function BlockCard(props: {
    block: PageBlock;
    first: boolean;
    last: boolean;
    slug: string;
    onChange: Update<PageBlock>;
    onMove: (by: number) => void;
    onRemove: () => void;
}) {
    const { block, slug, onChange } = props;
    const Icon = ICONS[block.type];
    return (
        <section className="admin-card p-0">
            <header className="flex items-center gap-2 border-b border-gray-300/20 py-1 pr-2 pl-4">
                <Icon className="size-4 opacity-60" aria-hidden="true" />
                <h2 className="text-sm font-semibold">{BLOCK_NAMES[block.type]}</h2>
                <div className="ml-auto flex">
                    <IconButton label="Move up" disabled={props.first} onClick={() => props.onMove(-1)}>
                        <ArrowUp />
                    </IconButton>
                    <IconButton label="Move down" disabled={props.last} onClick={() => props.onMove(1)}>
                        <ArrowDown />
                    </IconButton>
                    <IconButton label="Remove" onClick={props.onRemove}>
                        <Trash />
                    </IconButton>
                </div>
            </header>
            <div className="flex flex-col gap-3 p-4">
                {block.type === "hero" && <HeroFields block={block} slug={slug} onChange={narrow("hero", onChange)} />}
                {block.type === "text" && <TextFields block={block} slug={slug} onChange={narrow("text", onChange)} />}
                {block.type === "features" && <FeaturesFields block={block} onChange={narrow("features", onChange)} />}
                {block.type === "image" && <ImageFields block={block} slug={slug} onChange={narrow("image", onChange)} />}
                {block.type === "faq" && <FaqFields block={block} onChange={narrow("faq", onChange)} />}
                {block.type === "cta" && <CtaFields block={block} onChange={narrow("cta", onChange)} />}
            </div>
        </section>
    );
}

/** Lets a block's fields update just their own block type. */
function narrow<T extends BlockType>(type: T, onChange: Update<PageBlock>): Update<BlockOf<T>> {
    return (update) => onChange((block) => (block.type === type ? update(block as BlockOf<T>) : block));
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="admin-label">
            <span className="text-xs opacity-60">{label}</span>
            {children}
        </label>
    );
}

function Area(props: { value: string; onChange: (value: string) => void; placeholder?: string; className?: string }) {
    return (
        <textarea
            value={props.value}
            onChange={(event) => props.onChange(event.target.value)}
            placeholder={props.placeholder}
            rows={2}
            className={`admin-input resize-none field-sizing-content ${props.className ?? ""}`}
        />
    );
}

function HeroFields({ block, slug, onChange }: { block: BlockOf<"hero">; slug: string; onChange: Update<BlockOf<"hero">> }) {
    return (
        <>
            <Field label="Title">
                <input
                    value={block.title}
                    onChange={(event) => onChange((b) => ({ ...b, title: event.target.value }))}
                    className="admin-input text-lg font-bold"
                />
            </Field>
            <Field label="Subtitle">
                <Area value={block.subtitle} onChange={(subtitle) => onChange((b) => ({ ...b, subtitle }))} />
            </Field>
            <ImageInput label="Background image" slug={slug} value={block.image} onChange={(image) => onChange((b) => ({ ...b, image }))} />
            <LinksInput links={block.links} onChange={(links) => onChange((b) => ({ ...b, links }))} />
        </>
    );
}

function TextFields({ block, slug, onChange }: { block: BlockOf<"text">; slug: string; onChange: Update<BlockOf<"text">> }) {
    const [uploading, setUploading] = useState("");
    const trackUpload = use(UploadTracker);

    // Pasted or dropped images get a placeholder where the cursor was, swapped for the
    // real Markdown once uploaded, so typing during the upload doesn't move them.
    async function insertImages(files: File[], at: number) {
        const images = files.filter((file) => file.type.startsWith("image/") || /\.hei[cf]$/i.test(file.name));
        if (images.length === 0) return;
        const placeholder = `![Uploading ${newId()}…]()`;
        const swap = (text: string) => onChange((b) => ({ ...b, markdown: b.markdown.replace(placeholder, text) }));
        onChange((b) => ({ ...b, markdown: `${b.markdown.slice(0, at)}${placeholder}${b.markdown.slice(at)}` }));
        try {
            const upload = uploadFiles(images, `pages/${slug}`, setUploading);
            trackUpload(upload);
            const uploaded = await upload;
            swap(uploaded.map((file) => `![](${file.publicUrl})`).join("\n\n"));
            setUploading("");
        } catch (caught) {
            swap("");
            setUploading(caught instanceof Error ? caught.message : String(caught));
        }
    }

    return (
        <>
            <textarea
                value={block.markdown}
                onChange={(event) => onChange((b) => ({ ...b, markdown: event.target.value }))}
                onPaste={(event) => {
                    const files = [...event.clipboardData.files];
                    if (files.length === 0) return;
                    event.preventDefault();
                    void insertImages(files, event.currentTarget.selectionStart);
                }}
                onDrop={(event) => {
                    const files = [...event.dataTransfer.files];
                    if (files.length === 0) return;
                    event.preventDefault();
                    void insertImages(files, event.currentTarget.selectionStart);
                }}
                placeholder="Markdown"
                aria-label="Markdown"
                className="admin-input min-h-32 resize-none font-mono text-sm leading-relaxed field-sizing-content"
            />
            {uploading && <p className="text-xs opacity-60">{uploading}</p>}
        </>
    );
}

function FeaturesFields({ block, onChange }: { block: BlockOf<"features">; onChange: Update<BlockOf<"features">> }) {
    return (
        <>
            <Field label="Heading">
                <input value={block.title} onChange={(event) => onChange((b) => ({ ...b, title: event.target.value }))} className="admin-input" />
            </Field>
            <Items
                items={block.items}
                empty={{ title: "", body: "" }}
                addLabel="Add feature"
                onChange={(items) => onChange((b) => ({ ...b, items }))}
                render={(item, set) => (
                    <>
                        <input value={item.title} onChange={(event) => set({ ...item, title: event.target.value })} placeholder="Title" aria-label="Title" className="admin-input font-semibold" />
                        <Area value={item.body} onChange={(body) => set({ ...item, body })} placeholder="Description" />
                    </>
                )}
            />
        </>
    );
}

function FaqFields({ block, onChange }: { block: BlockOf<"faq">; onChange: Update<BlockOf<"faq">> }) {
    return (
        <>
            <Field label="Heading">
                <input value={block.title} onChange={(event) => onChange((b) => ({ ...b, title: event.target.value }))} className="admin-input" />
            </Field>
            <Items
                items={block.items}
                empty={{ question: "", answer: "" }}
                addLabel="Add question"
                onChange={(items) => onChange((b) => ({ ...b, items }))}
                render={(item, set) => (
                    <>
                        <input value={item.question} onChange={(event) => set({ ...item, question: event.target.value })} placeholder="Question" aria-label="Question" className="admin-input font-semibold" />
                        <Area value={item.answer} onChange={(answer) => set({ ...item, answer })} placeholder="Answer" />
                    </>
                )}
            />
        </>
    );
}

function ImageFields({ block, slug, onChange }: { block: BlockOf<"image">; slug: string; onChange: Update<BlockOf<"image">> }) {
    return (
        <>
            <ImageInput label="Image" slug={slug} value={block.src} onChange={(src) => onChange((b) => ({ ...b, src }))} />
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Alt text">
                    <input value={block.alt} onChange={(event) => onChange((b) => ({ ...b, alt: event.target.value }))} className="admin-input" />
                </Field>
                <Field label="Caption">
                    <input value={block.caption} onChange={(event) => onChange((b) => ({ ...b, caption: event.target.value }))} className="admin-input" />
                </Field>
            </div>
        </>
    );
}

function CtaFields({ block, onChange }: { block: BlockOf<"cta">; onChange: Update<BlockOf<"cta">> }) {
    return (
        <>
            <Field label="Heading">
                <input value={block.title} onChange={(event) => onChange((b) => ({ ...b, title: event.target.value }))} className="admin-input text-lg font-bold" />
            </Field>
            <Field label="Text">
                <Area value={block.body} onChange={(body) => onChange((b) => ({ ...b, body }))} />
            </Field>
            <LinksInput links={block.links} onChange={(links) => onChange((b) => ({ ...b, links }))} />
        </>
    );
}

function Items<T>(props: {
    items: T[];
    empty: T;
    addLabel: string;
    onChange: (items: T[]) => void;
    render: (item: T, set: (item: T) => void) => ReactNode;
}) {
    const { items, onChange } = props;
    return (
        <div className="flex flex-col gap-2">
            {items.map((item, index) => (
                <div key={index} className="flex items-start gap-2 rounded-xl bg-gray-500/5 p-2">
                    <div className="flex flex-1 flex-col gap-2">
                        {props.render(item, (next) => onChange(items.with(index, next)))}
                    </div>
                    <IconButton label="Remove" onClick={() => onChange(items.toSpliced(index, 1))}>
                        <X />
                    </IconButton>
                </div>
            ))}
            <button type="button" className="admin-btn self-start" onClick={() => onChange([...items, props.empty])}>
                <Plus className="size-4" aria-hidden="true" /> {props.addLabel}
            </button>
        </div>
    );
}

function LinksInput({ links, onChange }: { links: PageLink[]; onChange: (links: PageLink[]) => void }) {
    return (
        <div className="flex flex-col gap-2">
            {links.map((link, index) => (
                <div key={index} className="flex items-center gap-2">
                    <input
                        value={link.label}
                        onChange={(event) => onChange(links.with(index, { ...link, label: event.target.value }))}
                        placeholder="Button text"
                        aria-label="Button text"
                        className="admin-input w-2/5"
                    />
                    <input
                        value={link.href}
                        onChange={(event) => onChange(links.with(index, { ...link, href: event.target.value }))}
                        placeholder="https://"
                        aria-label="Link"
                        aria-invalid={isBadHref(link.href)}
                        className="admin-input flex-1 font-mono text-sm aria-invalid:border-red-500"
                    />
                    <IconButton label="Remove button" onClick={() => onChange(links.toSpliced(index, 1))}>
                        <X />
                    </IconButton>
                </div>
            ))}
            <button type="button" className="admin-btn self-start" onClick={() => onChange([...links, { label: "", href: "" }])}>
                <Plus className="size-4" aria-hidden="true" /> Add button
            </button>
        </div>
    );
}

function ImageInput(props: { label: string; slug: string; value: string; onChange: (url: string) => void }) {
    const [uploading, setUploading] = useState("");
    const trackUpload = use(UploadTracker);
    // Bumped by every new choice, so an older upload finishing late can't replace it.
    const choice = useRef(0);

    function type(url: string) {
        choice.current++;
        setUploading("");
        props.onChange(url);
    }

    async function upload(files: File[]) {
        if (files.length === 0) return;
        const mine = ++choice.current;
        const report = (message: string) => mine === choice.current && setUploading(message);
        try {
            const upload = uploadFiles(files.slice(0, 1), `pages/${props.slug}`, report);
            trackUpload(upload);
            const [uploaded] = await upload;
            if (mine !== choice.current) return;
            props.onChange(uploaded.publicUrl);
            setUploading("");
        } catch (caught) {
            report(caught instanceof Error ? caught.message : String(caught));
        }
    }

    return (
        <Field label={props.label}>
            <div className="flex items-center gap-2">
                {props.value && <img src={props.value} alt="" className="size-10 shrink-0 rounded-md object-cover" />}
                <input
                    type="url"
                    value={props.value}
                    onChange={(event) => type(event.target.value)}
                    placeholder="https://"
                    className="admin-input flex-1 font-mono text-sm"
                />
                <span className="admin-btn relative px-2 focus-within:ring-2 focus-within:ring-primary/40" title="Upload">
                    <Upload className="size-4" aria-hidden="true" />
                    <input
                        type="file"
                        aria-label="Upload image"
                        accept="image/*,.heic,.heif"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        onChange={(event) => {
                            void upload([...(event.target.files ?? [])]);
                            event.target.value = ""; // So picking the same file again still uploads it.
                        }}
                    />
                </span>
            </div>
            {uploading && <span className="text-xs font-normal opacity-60">{uploading}</span>}
        </Field>
    );
}
