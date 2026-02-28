/**
 * Lightweight Zod → JSON Schema converter for MCP tool input schemas.
 *
 * Handles the Zod types used in tools.ts:
 *   ZodString, ZodNumber, ZodBoolean, ZodEnum, ZodOptional,
 *   ZodDefault, ZodObject, ZodRecord, ZodArray, ZodUnion
 *
 * We avoid pulling in zod-to-json-schema to keep the package lean.
 */

import { z } from "zod";

export type JsonSchema = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  default?: unknown;
  additionalProperties?: boolean | JsonSchema;
  [key: string]: unknown;
};

export function zodToJsonSchema(
  schema: z.ZodTypeAny,
  seen = new Set<z.ZodTypeAny>()
): JsonSchema {
  if (seen.has(schema)) return {};
  seen.add(schema);

  // Unwrap ZodDefault
  if (schema instanceof z.ZodDefault) {
    const inner = zodToJsonSchema(schema._def.innerType, seen);
    return { ...inner, default: schema._def.defaultValue() };
  }

  // Unwrap ZodOptional
  if (schema instanceof z.ZodOptional) {
    return zodToJsonSchema(schema._def.innerType, seen);
  }

  // Unwrap ZodNullable
  if (schema instanceof z.ZodNullable) {
    const inner = zodToJsonSchema(schema._def.innerType, seen);
    return { ...inner, type: [inner.type as string, "null"].filter(Boolean) };
  }

  const description: string | undefined =
    (schema._def as { description?: string }).description;

  // ZodString
  if (schema instanceof z.ZodString) {
    const checks = schema._def.checks as Array<{
      kind: string;
      value?: number;
    }>;
    const result: JsonSchema = { type: "string" };
    if (description) result.description = description;
    for (const check of checks) {
      if (check.kind === "min") result.minLength = check.value;
      if (check.kind === "max") result.maxLength = check.value;
      if (check.kind === "url") result.format = "uri";
      if (check.kind === "email") result.format = "email";
    }
    return result;
  }

  // ZodNumber
  if (schema instanceof z.ZodNumber) {
    const checks = schema._def.checks as Array<{
      kind: string;
      value?: number;
    }>;
    const result: JsonSchema = { type: "number" };
    if (description) result.description = description;
    for (const check of checks) {
      if (check.kind === "min") result.minimum = check.value;
      if (check.kind === "max") result.maximum = check.value;
      if (check.kind === "int") result.type = "integer";
    }
    return result;
  }

  // ZodBoolean
  if (schema instanceof z.ZodBoolean) {
    const result: JsonSchema = { type: "boolean" };
    if (description) result.description = description;
    return result;
  }

  // ZodEnum
  if (schema instanceof z.ZodEnum) {
    const result: JsonSchema = {
      type: "string",
      enum: schema._def.values,
    };
    if (description) result.description = description;
    return result;
  }

  // ZodObject
  if (schema instanceof z.ZodObject) {
    const shape = schema._def.shape() as Record<string, z.ZodTypeAny>;
    const properties: Record<string, JsonSchema> = {};
    const required: string[] = [];

    for (const [key, value] of Object.entries(shape)) {
      properties[key] = zodToJsonSchema(value, seen);

      // A field is required if it's not Optional and not has a Default
      const isOptional =
        value instanceof z.ZodOptional ||
        value instanceof z.ZodDefault ||
        (value instanceof z.ZodDefault &&
          value._def.innerType instanceof z.ZodOptional);

      if (!isOptional) {
        required.push(key);
      }
    }

    const result: JsonSchema = {
      type: "object",
      properties,
    };
    if (required.length > 0) result.required = required;
    if (description) result.description = description;
    return result;
  }

  // ZodRecord
  if (schema instanceof z.ZodRecord) {
    const result: JsonSchema = {
      type: "object",
      additionalProperties: zodToJsonSchema(schema._def.valueType, seen),
    };
    if (description) result.description = description;
    return result;
  }

  // ZodArray
  if (schema instanceof z.ZodArray) {
    const result: JsonSchema = {
      type: "array",
      items: zodToJsonSchema(schema._def.type, seen),
    };
    if (description) result.description = description;
    return result;
  }

  // ZodUnion
  if (schema instanceof z.ZodUnion) {
    return {
      oneOf: (schema._def.options as z.ZodTypeAny[]).map((o) =>
        zodToJsonSchema(o, seen)
      ),
    };
  }

  // ZodLiteral
  if (schema instanceof z.ZodLiteral) {
    return { const: schema._def.value };
  }

  // ZodAny / ZodUnknown fallback
  return {};
}
