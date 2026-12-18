# Postman

[Project documentation](../../README.md)

Import [meal-planner.postman_collection.json](../postman/meal-planner.postman_collection.json)
using Postman's **Import → Files**. The collection uses the v2.1 format, keeps
all configuration in collection variables, and requires no separate environment.
Start the Rails server separately after `bin/rails db:prepare`.

The collection groups requests by resource. Requests
run independently and have no scripts. Set `base_url` (default
`http://127.0.0.1:3000`) and the ID variables a request uses, such as
`meal_id`, `menu_id`, or `slot_id`, from earlier responses. `date` and
`week_start` take `YYYY-MM-DD` dates; `week_start` must be a Monday.

Keep the collection's defaults local and its examples synthetic. Update it
alongside changes to routes and request bodies. The [API reference](../reference/api.md)
defines each request and response.

## Get a development access token

Create a separate Single Page Application in the
[same tenant](setup.md#configure-auth0), so its token endpoint authentication
method is **None**. Keep only the Authorization Code grant, enable only the
`Username-Password-Authentication` connection, and register Postman's callback
URL for browser authorization, `https://oauth.pstmn.io/v1/browser-callback`. Set its client ID as
`postman_client_id` under `auth0` in the development credentials, or as
`AUTH0_POSTMAN_CLIENT_ID`. Rails accepts it only in development.

Set the collection variables `auth0_tenant` (the tenant hostname),
`auth0_client_id`, and `auth0_audience`. Open the collection's
**Authorization** tab and check these OAuth 2.0 settings.

| Setting | Value |
| --- | --- |
| Grant Type | Authorization Code (With PKCE) |
| Authorize using browser | On |
| Callback URL | The exact callback URL registered in Auth0. |
| Auth URL | `https://{{auth0_tenant}}/authorize?audience={{auth0_audience}}` |
| Access Token URL | `https://{{auth0_tenant}}/oauth/token` |
| Client ID | Postman application's client ID. |
| Code Challenge Method | SHA-256 |
| Scope | `openid profile email` |

Select **Get New Access Token**, sign in with your development email and
password, then select **Use Token**. Requests inherit the collection's authorization
and send the access token as a Bearer header. Run **Get signed-in user** and
check `data.user` for your profile. A login without a Comal account gets
`403 account_required` on every request.
[Postman OAuth 2.0 settings](https://learning.postman.com/latest-v-12/docs/use/send-requests/authorization/oauth-20)

## Exercise household requests

Open **Household** and run **Get household** with a member token. To
rename the household, add a member, issue a new set-password link, or remove
a member, use the owner's token. Set `membership_id` from `data.member.id`
in **Add household member** or from `data.members[].id` in **Get household**.
Share returned password links privately and keep them out of saved examples.

Use **Delete signed-in account** with a development account intended for
deletion. It deletes the signed-in account and can hide the household when
the caller is its last active member.
See the [household API](../reference/api.md#household) and
[`DELETE /me`](../reference/api.md#delete-me) for the contract.

## Issue a realtime ticket

Run **Issue realtime ticket** with a member access token. Treat the
response's ticket as a credential and keep it out of saved examples.
See the [realtime API](../reference/api.md#realtime) to use it for a Cable
connection.
