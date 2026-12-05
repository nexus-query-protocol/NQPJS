import type {
    NqpAggregateFunction,
    NqpExpression,
    NqpQuery
} from "../types/core.js";

/** Fluent, strongly typed builder for NQP query documents. */
export class NqpQueryBuilder<T extends object = Record<string, unknown>> {
    private document: NqpQuery = {
        version: "1.0"
    };

    select(...fields: (keyof T & string)[]): this {
        this.document.select = [...fields];
        return this;
    }

    where(expression: NqpExpression): this {
        this.document.filter = expression;
        return this;
    }

    orderBy(
        field: keyof T & string,
        direction: "asc" | "desc" = "asc"
    ): this {
        (this.document.sort ??= []).push({ field, direction });
        return this;
    }

    page(limit: number, offset = 0): this {
        this.document.page = { limit, offset };
        return this;
    }

    after(cursor: string, limit = 20): this {
        this.document.page = { limit, after: cursor };
        return this;
    }

    before(cursor: string, limit = 20): this {
        this.document.page = { limit, before: cursor };
        return this;
    }

    take(limit: number): this {
        return this.page(limit, this.document.page?.offset ?? 0);
    }

    skip(offset: number): this {
        return this.page(this.document.page?.limit ?? 20, offset);
    }

    count(value = true): this {
        this.document.count = value;
        return this;
    }

    distinct(...fields: (keyof T & string)[]): this {
        this.document.distinct = [...fields];
        return this;
    }

    aggregate(
        field: keyof T & string,
        fn: NqpAggregateFunction,
        alias?: string
    ): this {
        (this.document.aggregate ??= []).push({
            field,
            function: fn,
            ...(alias ? { alias } : {})
        });

        return this;
    }

    groupBy(...fields: (keyof T & string)[]): this {
        (this.document.groupBy ??= []).push({ fields: [...fields] });
        return this;
    }

    build(): NqpQuery {
        return structuredClone(this.document);
    }
}

export const query = <
    T extends object = Record<string, unknown>
>(): NqpQueryBuilder<T> => new NqpQueryBuilder<T>();
