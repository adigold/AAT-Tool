# AAT for WordPress (AAT Review)

The WordPress version of AAT, as a plugin. Same tray, pin, pen and prompt as the Next.js version, plus what a team needs on a WordPress site:

- **Shared comments.** Comments are saved in the WordPress database, so everyone sees the same pins, with names and times.
- **A review link for people without a WordPress account.** Editors and admins get the tool when logged in. Anyone else (an agency, a client, a colleague) can comment through a secret link. An admin can turn the link off or replace it at any time.
- **Team workflow.** Resolve and reopen comments. Editors can delete any comment, guests only their own. A one-click "copy review link for this page" button.
- **Right-to-left text.** Comments in Hebrew or Arabic display correctly.

Built by [Tzur Rupin](https://www.linkedin.com/in/tzrupin/) at [Dots™](https://dotstech.com).

## Install

1. Download [`aat-review.zip`](./aat-review.zip).
2. In WordPress: **Plugins > Add New > Upload Plugin**, choose the zip, then **Activate**.
3. If the site uses page caching (Kinsta, WP Rocket, Cloudflare and so on), clear the cache once.

Requires WordPress 5.8+ and PHP 7.4+.

## Use it

- **Editors and admins:** open any page while logged in. The tray is on the right edge.
- **Everyone else:** go to **AAT Review > Settings**, copy the review link and send it. The first time they comment, they type their name; it is remembered in their browser.
- **Turn comments into work:** open the comments panel, then copy one comment or "all open as one prompt" and paste it into Claude Code or any coding agent. Each prompt has the page, the element's selector, text and styles, and a screenshot with the mark drawn in red.
- **Stop a link:** "Create a new link" in the settings ends the old one at once.

## How it is built

```text
aat-review/
  aat-review.php            Settings page, comments list, REST API (aat-review/v1), storage
  assets/loader.js          About 1 KB on every page. Loads the tool only for editors or link holders
  assets/aat.js             The tool: tray, pin, pen, comment box, panel, prompt builder
  assets/modern-screenshot.js   Bundled screenshot library (MIT)
  uninstall.php             Removes settings, comments and screenshots when the plugin is deleted
```

- **Visitors** get only the small loader. It does nothing unless the browser holds a review link key or the user is a logged-in editor. This keeps it compatible with full-page caching.
- **Access.** Team requests use the WordPress REST nonce and need `edit_others_posts`. Link requests send the key, compared with `hash_equals`. Without either the API answers 401.
- **Storage.** Comments are a private post type (`aat_note`). Screenshots are stored as PNG data in a hidden post type (`aat_shot`), not the Media Library, and are served only to the team and link holders.
- **Limits for guests.** 60 comments per hour per address, 2,000 comments in total, screenshots up to 2 MB and PNG only.
- **Nothing leaves the site.** No outside service is called; the screenshot library ships inside the plugin.
- **Contained.** The UI lives in a shadow root, so the theme's CSS cannot touch it and it never changes the page.

## WordPress-specific fixes

- Themes that use Alpine.js or Vue attributes (`:href`, `@click`, `x-transition:enter`) made screenshots come out blank, because those names are invalid in the SVG used for the capture. The plugin strips them from the screenshot copy only.
- Page embeds that grab focus no longer steal typing from the comment box.
- Clicks made by scripts are ignored, so they can't open a comment box by themselves.

## Differences from the Next.js version

The Next.js version keeps notes in the browser and is for admins only. This version is for review with a team and outside people, so comments are stored on the site and a link holder can add them. Everything else (the tray, the pen, the prompt format, the design) follows [`SKILL.md`](../SKILL.md).

## Credits

- Built by [Tzur Rupin](https://www.linkedin.com/in/tzrupin/) at [Dots™](https://dotstech.com).
- Based on [AAT](https://github.com/adigold/AAT-Tool) by Adi Goldstein.
- Screenshots by [modern-screenshot](https://github.com/qq15725/modern-screenshot) (MIT).

Dots™ is a trademark of Dots US Inc. The code is MIT licensed like the rest of this repo.
