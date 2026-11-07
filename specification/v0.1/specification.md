# Nexus Query Protocol v0.1

## 1. Purpose

NQP defines a JSON query document for retrieving resources over HTTP. It is designed for complex queries that are awkward to express as URL query strings.

## 2. Query endpoint

A server MAY expose:

`POST /{resource}/query`

Recommended media type:

`application/nqp+json`

The operation is read-oriented: executing a query MUST NOT mutate the target resource.

## 3. Query document

Top-level members:

- `version`: protocol version. v0.1 is `"0.1"`.
- `select`: array of resource fields to project.
- `filter`: expression tree.
- `sort`: ordered sort definitions.
- `page`: offset/limit pagination.

Unknown extension members SHOULD be ignored only when the server advertises tolerant parsing; otherwise they SHOULD produce a validation error.

## 4. Filtering

Comparison form:

`{ "eq": ["field", value] }`

Supported operators:

- `eq`
- `neq`
- `gt`
- `gte`
- `lt`
- `lte`

Logical forms:

`{ "and": [ expression, ... ] }`
`{ "or": [ expression, ... ] }`
`{ "not": expression }`

Null forms:

`{ "isNull": "field" }`
`{ "isNotNull": "field" }`

## 5. Sorting

```json
[{ "field": "name", "direction": "asc" }]
```

Direction is `asc` or `desc`.

## 6. Paging

```json
{ "limit": 50, "offset": 0 }
```

Servers MUST enforce a maximum page size.

## 7. Response

A successful response uses:

```json
{
  "version": "0.1",
  "data": [],
  "page": {
    "limit": 50,
    "offset": 0,
    "count": 0,
    "hasMore": false
  }
}
```

## 8. Errors

Errors use:

```json
{
  "error": {
    "code": "NQP_INVALID_QUERY",
    "message": "The query is invalid.",
    "details": [
      {
        "code": "INVALID_PAGE_SIZE",
        "message": "Page limit is too large.",
        "path": "$.page.limit"
      }
    ]
  }
}
```

## 9. Design constraints

The protocol MUST remain independent of a particular ORM or database. Server implementations SHOULD parse into an internal AST, validate it, apply authorization/policy, then translate it to the selected data provider.
