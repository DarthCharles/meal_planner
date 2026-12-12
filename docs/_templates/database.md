# Database

[Project documentation](../../README.md)

<One sentence: what database this describes.>

## Diagram

```mermaid
erDiagram
  <TABLE> ||--o{ <TABLE> : <relation>
```

## Conventions

<!-- Rules shared by every table: keys, codes stored instead of lookup tables,
value limits. -->

## <Group of tables>

### `<table>`

<One sentence: what a row represents.>

| Column | Type | Null | Description |
|---|---|---|---|
| `<column>` | <type> | <yes/no> | <...> |

- **Constraints:** <unique indexes, checks, foreign keys>
- **Relations:** <what references it and what deleting a row removes>

## Deleting records

| Deleting | Also deletes | Blocked when |
|---|---|---|
| <record> | <dependent records> | <condition, or —> |
