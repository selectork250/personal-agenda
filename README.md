# Dayplan — Personal Agenda Web App

A responsive multi-user agenda app built with HTML, CSS, vanilla JavaScript and Supabase. It includes account registration/login, private tasks, calendar, habit tracking, progress summaries and profile settings.

## Project structure

```text
personal-agenda/
├── index.html
├── css/style.css
├── js/config.js
├── js/app.js
├── supabase/schema.sql
└── README.md
```

## 1. Create and configure Supabase

1. Create a free project at https://supabase.com/.
2. Open **Project Settings → API** (or **Data API / API Keys**, depending on the dashboard layout).
3. Copy the Project URL and the `anon` / publishable public key.
4. Open `js/config.js` and replace the two placeholder strings:

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY"
};
```

Only use the public anon/publishable key in this browser app. Never use a `service_role` or secret key in frontend code.

5. In Supabase, open **SQL Editor → New query**.
6. Paste all contents of `supabase/schema.sql` and run it.
7. In **Authentication → URL Configuration**, add your local development URL and deployed GitHub Pages URL to the allowed redirect URLs when using password reset. For example:
   - `http://127.0.0.1:5500/**`
   - `https://YOUR-GITHUB-USERNAME.github.io/**`
   - If deploying a project repository: `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPOSITORY/**`

For initial testing, you can turn off email confirmations in **Authentication → Providers → Email**. For a public launch, keep email confirmation enabled and configure your email provider/SMTP settings as needed.

## 2. Run locally in VS Code

1. Open this folder in VS Code.
2. Install the **Live Server** extension by Ritwick Dey if it is not already installed.
3. Right-click `index.html` and select **Open with Live Server**.
4. Create a user account and test adding tasks and habits.

You can also use a local static server. Do not open the HTML file directly with a `file://` URL.

## 3. Deploy with GitHub Pages

1. Create a new GitHub repository, for example `personal-agenda`.
2. In VS Code, open Terminal in the project folder and run:

```bash
git init
git add .
git commit -m "Build personal agenda app"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/personal-agenda.git
git push -u origin main
```

3. On GitHub, open the repository → **Settings → Pages**.
4. Under Build and deployment, choose **Deploy from a branch**.
5. Select branch `main`, folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. Your site will be:
   `https://YOUR-GITHUB-USERNAME.github.io/personal-agenda/`
7. Add this deployed URL to Supabase Authentication URL Configuration.

## Included features

- Email/password sign-up, sign-in, sign-out and password reset
- Per-account private data enforced by PostgreSQL Row Level Security
- Dashboard with today's task counts and completion percentage
- Create, edit, delete, complete, search and filter tasks
- Monthly calendar with task counts and selected-day details
- Habit creation and daily check-ins
- Profile display-name update
- Light/dark appearance preference
- Responsive desktop and mobile layout

## Important notes

- The app requires Supabase configuration and the SQL schema before account and cloud features work.
- GitHub Pages hosts static files only. Supabase provides authentication and cloud database functionality.
- The Supabase public anon/publishable key is intended to be exposed in browser apps when Row Level Security is correctly configured. Do not expose secret/service-role keys.
- This is a strong functional starter application. Before a large public launch, add production email/SMTP configuration, custom domain if desired, backups, rate limiting/abuse controls, accessibility review and broader device/browser testing.
