# Sign in to Comal

[Project documentation](../../README.md)

Sign in to open your menus, recipes, ingredients, and shopping lists.

## Concepts

- **Auth0** hosts Comal's sign-in page and manages your login session.
- **Comal account:** A household owner adds you to their household by invitation.
  There is no sign-up form.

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
check the address on the **Add** button before pressing it. Use
**Share link** or **Copy link** to send them a message with the link and
the three sign-in steps. Closing the sheet discards the link.
Choose **New link** on a pending invitation to send a replacement.

## Sign in

On a new browser, Comal opens with a welcome that fans out sample menus for
today and the next two days. After your first successful sign-in, this
browser shows a welcome-back ticket with today's date the next time you need
to sign in. Choose **EN** or **ES** at the top to change Comal's language.

Choose **Sign in** to continue to Auth0. The sign-in page follows the language
you chose in Comal. Enter your email address and password.
Auth0 returns you to Comal after you sign in. If you opened a link to a saved
menu, shopping list, editor, or preview, Comal opens that link.

### When you do not have access

If your login has no Comal account, a screen explains that a household owner
needs to add you. The place card shows your signed-in email or profile name
when available. Choose **Sign out** to leave that session, then sign in again after
the owner adds you.

### When you are offline

Connect to the internet to enable **Sign in**.

### When sign-in fails

Choose **Try again** to start sign-in again. If Comal asks you to sign in while
you are using the app, completing sign-in returns you to the current page.

### When Comal asks for a secure address

Open Comal's HTTPS address to sign in. For local development, use `localhost`.

### When Comal cannot verify your session

If Comal says it cannot verify your session right now, wait a moment and choose
**Try again**. If a save reports that your session could not be verified, review
your changes and submit them again.

## Sign out

Open **Menu** and choose **Sign out**. Comal signs you out in its other tabs in
the same browser and discards unsaved drafts in those tabs and the current tab.

## Related

- [Weekly menus](menus.md)
- [Recipes and ingredients](recipes-and-ingredients.md)
- [Shopping lists](shopping-lists.md)
