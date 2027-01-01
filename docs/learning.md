# Learning Journey · 學習歷程

Each card has one Markdown file in [src/content/learning](../src/content/learning/). Its filename matches a published blog post. Both languages use the same link, date and category. Edit the title and summary for each language in the frontmatter.

The homepage shows the four most recent lessons in chronological order above Achievements. Each one links directly to its write-up. The full Learning Journey lists every published lesson, newest first.

## Add a card

Copy an existing file, name it after the blog post, and edit its frontmatter. For example, `src/content/learning/my-project.md` links to `src/content/blog/my-project.md`. Only published posts appear. Removing a card file leaves the post intact.

```yaml
---
zh-TW:
  title: "我的專案"
  summary: "我學到了什麼？"
en:
  title: "My project"
  summary: "What did I learn?"
---
```
