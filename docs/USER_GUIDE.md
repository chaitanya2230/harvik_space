# Harvik Space — User Guide

Welcome to **harvik_space**, the workplace communication platform for Harvik Technologies. This guide explains how administrators and employees use the platform day to day.

---

## 1. Getting Started

1. Open **harvik_space** in your web browser (local preview: `http://localhost:3000`).
2. On the **Sign In** page, enter your company email address and password, then click **Sign In**.
3. If this is your first sign-in with a temporary password, go to **Settings** (`/settings`) immediately to set a personal password (minimum 8 characters).

---

## 2. Administrator Workflow

Administrators (`ADMIN` role) have access to all employee features plus **Admin Overview** (`/admin`) and **User Management** (`/user-management`).

### 2.1 Log In & Explore the Admin Dashboard
1. Sign in at `/login` with your administrator account. You land on the **Dashboard** (`/dashboard`).
2. In the left sidebar under **Administration**, click **Admin Overview** (`/admin`).
3. On **Admin Overview**, you can view:
   - **Usage counts:** Active/Total Users, Active/Total Meetings, Chat Messages, and Shared Files.
   - **Service health:** Live status badges (`healthy` / `unavailable`) for **PostgreSQL Database**, **Redis Coordination**, and **LiveKit Media SFU**.
   - **Recent Audit Logs:** Security-sensitive actions (logins, failed logins, user creation, activation/deactivation, role changes, deletions, password changes, and ended meetings).

### 2.2 Create Employee Accounts
1. Click **User Management** (`/user-management`) in the sidebar (or **Manage Users** from the Admin Overview).
2. Scroll to **Add New Employee**.
3. Enter **Full Name**, **Email**, **Temporary Password** (at least 8 characters), and choose **Role** (`EMPLOYEE` or `ADMIN`).
4. Click **Create User**. Share the email and temporary password securely with the employee.

### 2.3 Assign Permissions & Manage Accounts
On **User Management** (`/user-management`), each user row offers:
- **Promote / Demote:** Switch a user's role between `EMPLOYEE` and `ADMIN` (immediately revokes their existing session tokens so new permissions take effect).
- **Deactivate / Activate:** Disable or re-enable account access. Deactivating a user blocks login and invalidates active tokens immediately.
- **Delete:** Permanently remove a user account after confirming in the dialog.
  *(Safety guards: you cannot deactivate or delete your own account, and you cannot demote or delete the last active administrator.)*

### 2.4 Manage Meetings, Settings, Notifications & Files
- **Meetings (`/meetings`):** Create instant or scheduled meetings, filter by status (`all`, `active`, `scheduled`, `ended`, `cancelled`), invite colleagues, join rooms, cancel scheduled meetings, or end active meetings.
- **Settings (`/settings`):** Update your own display name or change your password.
- **Notifications (`/notifications`):** Review system and meeting alerts and mark them as read.
- **Team Chat & Shared Files (`/chat`):** Message individuals or groups and share authorized attachments.

---

## 3. Employee Workflow

Employees (`EMPLOYEE` role) can manage their profile, join and schedule meetings, chat with colleagues, share files inside conversations, and view notifications.

### 3.1 Log In & Explore the Employee Dashboard
1. Sign in at `/login`.
2. On **Dashboard** (`/dashboard`), review counts for **Upcoming / Active Meetings**, **Conversations**, **Pending Invitations**, and **Unread Notifications**, plus quick links to jump into **Meetings** or **Team Chat**.

### 3.2 Update Your Profile & Change Your Password
1. Click **Profile** (`/profile`) in the sidebar (or via your top-right avatar menu) to update your **Full Name**. *(Email and Role are managed by your administrator.)*
2. Click **Settings** (`/settings`) to change your password:
   - Enter your **Current Password** and a **New Password** (minimum 8 characters).
   - Click **Change Password**. For security, older sessions are revoked and you will be redirected to sign in with your new password.

### 3.3 View Notifications
1. Check the bell icon (`🔔`) in the top header for your unread count.
2. Click the bell or **Notifications** (`/notifications`) in the sidebar to see meeting invitations, updates, cancellations, and message alerts.
3. Click **Mark read** on an item or **Mark all as read** at the top.

### 3.4 Join Meetings & Respond to Invitations
1. Open **Invitations** (`/invitations`) to see pending meeting invitations.
2. Click **Accept** (then **Join**) or **Decline**.
3. You can also click **Join** or **Join Meeting** directly from **Dashboard** or **Meetings**.

### 3.5 Communicate Using Team Chat
1. Open **Team Chat** (`/chat`). A green **Live** badge indicates your real-time WebSocket connection is active.
2. Click **+ New Chat** to start a **Direct Message** (1 colleague) or **Group Chat** (enter a Group Name and select multiple colleagues). Use the **Filter colleagues** search box to find people quickly.
3. Type a message at the bottom and click **Send**.
4. Hover/view your own sent messages to **Edit** or **Delete** them.

### 3.6 Share and Access Authorized Files
1. Open a conversation in **Team Chat** (`/chat`) and click **📎 Shared Files** in the conversation header.
2. Click **Choose File** and pick a supported file (`.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.png`, `.jpg`, `.jpeg`, `.txt`, `.csv`, max **25 MB**).
3. Click **Upload File**.
4. Only members of that conversation can see or **Download** the file. Only the uploader sees the **Delete** button for their uploaded file.

### 3.7 Log Out
Click your name/avatar in the top-right header and select **Sign Out**. Your current access token is revoked immediately.

---

## 4. Meeting Workflow (Step-by-Step)

### 4.1 Create or Schedule a Meeting
1. Go to **Meetings** (`/meetings`) and click **+ New Meeting**.
2. Enter a **Meeting Title**.
3. *(Optional)* Leave **Scheduled Start** and **Scheduled End** blank for an instant meeting, or pick start/end times and verify your **Timezone**.
4. *(Optional)* Add a **Description** and select colleagues under **Invite Colleagues**.
5. Click **Create Meeting**.

### 4.2 Invite Employees to an Existing Meeting
1. On **Meetings** (`/meetings`), find any `scheduled` or `active` meeting card.
2. Click **Invite**, select a colleague from the dropdown, and click **Send Invite**.

### 4.3 Pre-Join Lobby (Camera & Microphone Setup)
1. Click **Join Meeting** (or **Join** from Invitations/Dashboard) to enter the **Lobby** (`/meetings/<id>/lobby`).
2. Adjust your **Display Name** if needed.
3. Use **Camera On/Off** and **Mic On/Muted** to set your initial state, and choose your **Camera Device** or **Microphone Device** if multiple devices are attached.
4. Click **Join Meeting** to enter the live conference room.

### 4.4 Inside the Live Meeting Room
Once connected (`connected` badge in the top bar):
- **Microphone & Camera:** Use **🎤 Mic On / 🔇 Muted** and **📹 Cam On / 🚫 Cam Off** in the bottom bar.
- **Screen Sharing:** Click **🖥️ Share Screen** (and pick a screen/window/tab in your browser) to present; click **🖥️ Stop Share** when finished.
- **In-Meeting Chat & Reactions:** Click **💬 Chat** to open the room chat panel and send live messages, or click **👍** / **✋** to send quick reactions.
- **Layouts:** Click **Speaker View** / **Gallery View** in the top bar to switch layouts (Gallery View paginates up to 9 video tiles per page with **Previous / Next** controls).
- **Participant List & Host Controls:** Click **👥 Participants** to view attendees (and filter by name in rooms with >6 participants). Hosts see mute (`🔇`) and remove (`✕`) buttons next to remote participants.
- **Leave or End Meeting:**
  - Any participant can click **Leave** in the top-right to exit without ending the call for others.
  - The host can click **End All** and confirm in the dialog to end the meeting for every participant.
