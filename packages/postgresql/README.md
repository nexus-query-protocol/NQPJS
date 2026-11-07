# @nexus-query/postgresql

PostgreSQL SQL translation primitives for Nexus Query Protocol providers.

This package does not open database connections and does not depend on an HTTP framework. Database adapters can use `NqpPostgreSqlTranslator` to produce parameterized PostgreSQL statements and bind the returned values through their own driver.

`PostgreSqlSourceCatalog` maps public source aliases to configured tables or views, resolves column metadata through `information_schema`, caches metadata, and validates all query field references before execution. Unconfigured aliases are denied by default.