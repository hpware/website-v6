// Seed a new vault folder from the public Markdown without touching the source files.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Pass the path to the new Website folder");
mkdirSync(root);
mkdirSync(join(root, "Images"));
const copied = new Set();

function copyFolder(source, target, depth) {
    mkdirSync(join(root, target), { recursive: true });
    for (const name of readdirSync(source).filter(name => name.endsWith(".md"))) {
        let note = readFileSync(join(source, name), "utf8");
        if ((target === "Blog" || target === "Food") && !/^status:/m.test(note.split("\n---")[0])) {
            note = note.replace("\n---", "\nstatus: published\n---");
        }
        note = note.replace(/(?:\.\.\/){2,3}assets\/((?:blog\/|website\/)?([\w.-]+\.(?:jpe?g|png|gif|webp|avif)))/gi,
            (_, path, file) => {
                if (!copied.has(path)) {
                    writeFileSync(join(root, "Images", file), readFileSync(join("src/assets", path)), { flag: "wx" });
                    copied.add(path);
                }
                return "../".repeat(depth) + "Images/" + file;
            });
        writeFileSync(join(root, target, name), note, { flag: "wx" });
    }
}

copyFolder("src/content/blog", "Blog", 1);
copyFolder("src/content/food", "Food", 1);
copyFolder("src/content/achievements", "Achievements", 1);
for (const group of readdirSync("src/content/contributions", { withFileTypes: true })) {
    if (group.isDirectory()) copyFolder("src/content/contributions/" + group.name, "Contributions/" + group.name, 2);
}
