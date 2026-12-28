import React from "react";
import Field, { type FieldProps } from "./Field";

/** A field for a longer text. With `max` it stops there and shows how much is used. */
export default function TextBox({ max, disabled, ...rest }: Omit<FieldProps, "maxLength" | "editable" | "multiline"> & { max?: number; disabled?: boolean }) {
  return <Field {...rest} multiline maxLength={max} counter={!!max} editable={!disabled} />;
}
