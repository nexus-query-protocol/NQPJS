import type { NqpExpression, NqpFieldValue } from "../types/core.js";

/** Fluent expression builder for a single field. */
export class NqpField {
    constructor(public readonly name: string) {}

    eq(value: NqpFieldValue): NqpExpression {
        return { eq: [this.name, value] };
    }

    neq(value: NqpFieldValue): NqpExpression {
        return { neq: [this.name, value] };
    }

    gt(value: NqpFieldValue): NqpExpression {
        return { gt: [this.name, value] };
    }

    gte(value: NqpFieldValue): NqpExpression {
        return { gte: [this.name, value] };
    }

    lt(value: NqpFieldValue): NqpExpression {
        return { lt: [this.name, value] };
    }

    lte(value: NqpFieldValue): NqpExpression {
        return { lte: [this.name, value] };
    }

    isNull(): NqpExpression {
        return { isNull: [this.name] };
    }

    isNotNull(): NqpExpression {
        return { isNotNull: [this.name] };
    }

    contains(value: NqpFieldValue): NqpExpression {
        return { contains: [this.name, value] };
    }

    startsWith(value: NqpFieldValue): NqpExpression {
        return { startsWith: [this.name, value] };
    }

    endsWith(value: NqpFieldValue): NqpExpression {
        return { endsWith: [this.name, value] };
    }

    lower(): NqpExpression {
        return { lower: [this.name] };
    }

    upper(): NqpExpression {
        return { upper: [this.name] };
    }

    in(values: NqpFieldValue[]): NqpExpression {
        return { in: [this.name, values] };
    }

    notIn(values: NqpFieldValue[]): NqpExpression {
        return { notIn: [this.name, values] };
    }
}

export const field = (name: string): NqpField => new NqpField(name);

export const and = (...expressions: NqpExpression[]): NqpExpression => ({
    and: expressions
});

export const or = (...expressions: NqpExpression[]): NqpExpression => ({
    or: expressions
});

export const not = (expression: NqpExpression): NqpExpression => ({
    not: expression
});
