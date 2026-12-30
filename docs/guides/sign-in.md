# Sign in to Comal

[Project documentation](../../README.md)

Sign in to open your menus, recipes, ingredients, and shopping lists.

## Concepts

- **Auth0** hosts Comal's sign-in page and checks your password. An Auth0 login
  has to be created for you before you can sign in. There is no public sign-up.
- **Staying signed in:** You stay signed in on a browser or installed app, after
  refreshing or closing it, until two weeks pass without opening Comal, you sign
  out, or you lose access.
- **Comal account:** Your account gives you access to one household. If you sign
  in for the first time with an unused email, Comal creates your account and
  gives you a household of your own. If a household owner has already added
  you as a member, you enter their household.

## Set your password

When a household owner adds you, they send you a link to set your password.
The page opened by that link follows your browser’s language.

1. Open the link.
2. Choose a password.
3. Go back to Comal and sign in.

Anyone with the link can set the password, so keep it private. If it expires
before you use it, ask the owner for a new link.

### Send a password link

In **Household**, choose **Add a member**, enter their name and email, then
press **Add member**. Use **Share link** or **Copy link** to send them a
message with the link and the three sign-in steps. Closing the sheet discards the link.
Choose **New link** on a pending invitation to send a replacement.

## Sign in

Before you sign in, Comal shows one screen, the same on every device. Choose
**ES** or **EN** below the button to change Comal's language.

Choose **Sign in** to continue to Auth0. The sign-in page follows the language
you chose in Comal. Enter your email address and password.
Auth0 returns you to Comal after you sign in. If you opened a link to a saved
menu, shopping list, editor, or preview, Comal opens that link.

### When you do not have access

If another Comal account already uses your email or your account is no longer
active, ask whoever gave you access for help. Choose **Sign out** to end your
Auth0 session and return to Comal's sign-in screen.

### When you are offline

Connect to the internet to enable **Sign in**.

### When sign-in fails

Choose **Try again** to start sign-in again.

### When your session ends

Comal shows the sign-in screen as soon as it learns that your session ended, and
discards unsaved changes. Signing in returns you to the page you were on.

If Comal cannot reach the server to check your session, it offers
**Try again** instead of asking you to sign in.

## Sign out

Open **Menu** and choose **Sign out**. During your
[first week's steps](menus.md#plan-your-first-week), which have no menu, choose
**Sign out** on the first step. Comal signs you out in this browser, in
all its tabs, and discards their unsaved drafts. It also signs you out of Auth0,
so the next sign-in asks for your password. The tab you signed out from shows
**Signing out…** until the browser leaves. If it does not leave within about ten
seconds, the sign-in screen appears.

If Comal says it could not sign you out, you are still signed in. Check your
connection and try again.

## Related

- [Weekly menus](menus.md)
- [Recipes and ingredients](recipes-and-ingredients.md)
- [Shopping lists](shopping-lists.md)
