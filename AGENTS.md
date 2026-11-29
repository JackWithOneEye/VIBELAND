# AGENTS.md - VIBELAND Project Guide

## Commands

- **Start server**: `bun server.js` - Starts server on <http://localhost:3000>
- **No test suite**: This project has no automated tests

## Architecture

- **Runtime**: Bun-based web server with static HTML pages
- **Server**: server.js - Bun.serve() with route handlers; serves every file in pages/ at /<name> inside the shared site layout (layout()), links them on the home page, and handles /guestbook with dynamic HTML generation
- **Database**: SQLite (vibeland.db) managed via bun:sqlite, used for guestbook entries
- **Migrations**: migration/ directory - Sequential numbered migrations (001_initial_schema.js, etc.), run automatically on server start
- **Frontend**: Vanilla HTML/CSS/JS with retro 90s styling theme
- **Pages**: pages/ directory - One HTML file per page with inline CSS and JavaScript. A page starts with its `<head>` contents and holds only what goes inside the window; the server adds the doctype, styles.css, header, ticker and footer. Metas in its head: `heading`, `tagline`, `ticker`, optional `width` (`wide`/`extra-wide`) and `back` (footer link text), and `category` (`games`, `music`, `science`, `art`, `information`), `label` and optional `badge` (`llm`) for its home page link. Adding a file adds the page; restart the server to pick it up
- **Assets**: assets/ directory - Shared styles.css and other resources; the games against Claude share characters.js (the people Claude plays, their links and how they relate to each game), llm.js (prompts, key check, seat picker, table talk, game log, giving up and the vote on it) and table.css

## Code Style & Conventions

- Use **double quotes** for strings in JavaScript (not single quotes)
- HTML pages are standalone with inline `<style>` and `<script>` tags
- Inline CSS in HTML files, retro 90s aesthetic maintained
- Database queries use prepared statements: `db.prepare("SQL").run()` or `.all()`
- Migration files export `up(db)` and `down(db)` functions
- Server routes defined in routes object with GET/POST handlers or direct file responses
- Escape user input with escapeHtml() before rendering (see server.js example)
