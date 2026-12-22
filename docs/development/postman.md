# Postman

[Project documentation](../../README.md)

Import [meal-planner.postman_collection.json](../postman/meal-planner.postman_collection.json)
using Postman's **Import → Files**. The collection uses the v2.1 format, keeps
all configuration in collection variables, and requires no separate environment.
Start the Rails server separately after `bin/rails db:prepare`.

The collection groups requests by resource. Requests
run independently and have no scripts. Set `base_url` (default
`http://127.0.0.1:3000/api`) and the ID variables a request uses, such as
`meal_id`, `menu_id`, or `slot_id`, from earlier responses. `date` and
`week_start` take `YYYY-MM-DD` dates; `week_start` must be a Monday.

Keep the collection's defaults local and its examples synthetic. Update it
alongside changes to routes and request bodies. The [API reference](../reference/api.md)
defines each request and response.

## Create a session

Create a session for a development member. The command does not run in
production.

```bash
bin/rails sessions:create EMAIL=you@example.com
```

Copy the line it prints, such as `comal_session=<token>`, to the collection
variable `session_cookie`. Requests inherit the collection's authorization and
send it as the `Cookie` header. Treat it like a password: it signs in as that
member until two weeks pass without a request.

Requests that change data also send `Origin: {{app_origin}}`, which must equal
the `APP_ORIGIN` Rails runs with. It defaults to `http://127.0.0.1:5173`. For
`bin/dev --lan`, set the variable to the printed HTTPS address, and pass the
same address to the command so that it prints the right cookie name:

```bash
APP_ORIGIN=https://192.168.1.73:5173 bin/rails sessions:create EMAIL=you@example.com
```

Run **Get signed-in user** and check `data.user` for your profile. **Sign out**
ends the session. Signing in itself needs a browser, so the collection leaves
out `/auth/sign_in` and `/auth/callback`.

## Exercise household requests

Open **Household** and run **Get household** with a member's session. To
rename the household, add a member, issue a new set-password link, or remove
a member, use the owner's session. Set `membership_id` from `data.member.id`
in **Add household member** or from `data.members[].id` in **Get household**.
Share returned password links privately and keep them out of saved examples.

Use **Delete signed-in account** with a development account intended for
deletion. It deletes the signed-in account and can hide the household when
the caller is its last active member.
See the [household API](../reference/api.md#household) and
[`DELETE /me`](../reference/api.md#delete-me) for the contract.

## Issue a realtime ticket

Run **Issue realtime ticket** with a member's session. Treat the
response's ticket as a credential and keep it out of saved examples.
See the [realtime API](../reference/api.md#realtime) to use it for a Cable
connection; `/cable` is at the server's root, not under `base_url`.
