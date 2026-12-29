/** Wildcards alone never opt a browser into Markdown; ties favor HTML. */
export function prefersMarkdown(accept: string | null): boolean {
    const ranges = (accept ?? "").split(",").map((part) => {
        const [type = "", ...parameters] = part.trim().toLowerCase().split(";");
        const qualityParameter = parameters.find((parameter) => parameter.trim().startsWith("q="));
        const value = qualityParameter ? qualityParameter.trim().slice(2) : "1";
        const quality = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : 0;
        return { type: type.trim(), quality };
    });

    const markdown = Math.max(0, ...ranges.filter(({ type }) => type === "text/markdown").map(({ quality }) => quality));
    const htmlRange = ["text/html", "text/*", "*/*"]
        .map((type) => ranges.filter((range) => range.type === type))
        .find((matches) => matches.length > 0);
    const html = Math.max(0, ...(htmlRange ?? []).map(({ quality }) => quality));
    return markdown > html;
}
