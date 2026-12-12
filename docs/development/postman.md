# Postman

[Project documentation](../../README.md)

Import [meal-planner.postman_collection.json](../postman/meal-planner.postman_collection.json)
using Postman's **Import → Files**. The collection uses the v2.1 format, keeps
all configuration in collection variables, and requires no separate environment.
Start the Rails server separately after `bin/rails db:prepare`.

The collection holds one request for each route, grouped by resource: reference
data, settings, meals, ingredients, menus, menu slots, and shopping. Requests
run independently and have no scripts. Set `base_url` (default
`http://127.0.0.1:3000`) and the ID variables a request uses, such as
`meal_id`, `menu_id`, or `slot_id`, from earlier responses. `date` and
`week_start` take `YYYY-MM-DD` dates; `week_start` must be a Monday.

Keep the collection's defaults local and its examples synthetic. Update it
alongside changes to routes and request bodies. The [API reference](../reference/api.md)
defines each request and response.
