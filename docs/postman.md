# Postman

[Project documentation](../README.md)

Import [meal-planner.postman_collection.json](postman/meal-planner.postman_collection.json)
using Postman's **Import → Files**. The collection uses the v2.1 format, includes
all configuration in collection variables, and requires no separate environment.
Set `base_url` (default `http://127.0.0.1:3000`) and `people_count`. Start the
Rails server separately after `bin/rails db:prepare`.

Run folders **01–04 in order**. Response scripts capture the ingredient, recipe,
menu, slot, and checklist item IDs. Folder 01 reads the reference data and
settings, and writes the default people count back unchanged. Folder 02 creates uniquely named
demonstration ingredients with synthetic buying fields and merges a duplicate
into one of them, and folder 03 creates a recipe that uses them. Folder 04
updates the newest menu, plans next week's menu or finds the one it already has,
regenerates that menu in place, swaps and replaces a meal in it from its slot
options, and starts its shared checklist, reads it again with its ETag, and
refreshes it. The generator may choose other recipes, so shopping amounts depend
on the actual schedule. Folder 05 contains expected errors: validation failures, an
ingredient in use, a merge into itself, and an unknown menu; folder 06
removes the demonstration recipe's rows, archives it, and deletes the
demonstration ingredients. Select folders explicitly in Collection Runner to
keep the demonstration records, since running the entire collection also runs
the cleanup.

Keep the collection's defaults local and its examples synthetic. Update it
alongside changes to routes and request bodies. The [API reference](api.md)
defines each request and response.
