# Postman

[Project documentation](../README.md)

Import [meal-planner.postman_collection.json](postman/meal-planner.postman_collection.json)
using Postman's **Import → Files**. The collection uses the v2.1 format, includes
all configuration in collection variables, and requires no separate environment.
Set `base_url` (default `http://127.0.0.1:3000`), `locale` (`es` or `en`), and
`people_count`. Start the Rails server separately after migrations and seeds.

Run folders **01–06 in order**. Response scripts capture ingredient, recipe,
meal-type, and menu IDs. Folder 02 creates uniquely named demonstration ingredients.
Reference ratios are explicitly synthetic. Folder 06 updates the selected menu
and generation replaces the next weekly menu. The generator may choose other
recipes; weekly quantities reflect actual assignments, not guaranteed demo totals.
Folder 07 contains expected validation errors; folder 08 optionally deletes demo
records. Select folders explicitly in Collection Runner if you want to retain
the demo records, since running the entire collection also runs cleanup.

Keep the collection's defaults local and its examples synthetic. Update it
alongside changes to routes and request bodies. The [API reference](api.md)
defines each request and response.
