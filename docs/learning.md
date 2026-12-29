# Learning Journey · 學習歷程

Each card has one Markdown file in [src/content/learning](../src/content/learning/). Its filename matches a published blog post. Both languages use the same image, link, date and category.

## Change a picture

For the [BGP card](../src/content/learning/learning-bgp.md), put `bgp.webp` next to the Markdown file and remove the `#` from the image line.

```yaml
diagram: bgp
image: ./bgp.webp
```

Commit the picture along with the Markdown file. A local PNG or JPEG works too. For an already hosted picture, use an HTTPS URL or a site path such as `/images/bgp.png` for a file in `public/images/`.

The picture fits inside a 2:1 frame without cropping. If it adds information, set `imageAlt` alongside `title` and `summary` in each language.

Comment out `image` to restore the diagram. Change `diagram` to `bgp`, `dns`, `browser`, `deploy`, `routes` or `firewall` to switch illustrations. Omit both fields for a text-only card.

## Add a card

Copy an existing file, name it after the blog post, and edit its frontmatter. For example, `src/content/learning/my-project.md` links to `src/content/blog/my-project.md`. Only published posts appear. Removing a card file leaves the post intact.

```yaml
---
image: ./my-project.png
zh-TW:
  title: "我的專案"
  summary: "我學到了什麼？"
  imageAlt: "專案截圖"
en:
  title: "My project"
  summary: "What did I learn?"
  imageAlt: "Project screenshot"
---
```
