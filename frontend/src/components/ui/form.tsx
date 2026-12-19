import * as React from "react"

interface FormProps extends React.FormHTMLAttributes<HTMLFormElement> {}

export const Form = React.forwardRef<HTMLFormElement, FormProps>(
  ({ className, ...props }, ref) => {
    return (
      <form ref={ref} className={className} {...props} />
    )
  }
)
Form.displayName = "Form"

interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode
}

export const FormField: React.FC<FormFieldProps> = ({ className, children, ...props }) => {
  return (
    <div ref={null as any} className={`mb-4 ${className || ""}`} {...props}>
      {children}
    </div>
  )
}
FormField.displayName = "FormField"

// Attach Field as a static property for JSX usage like <Form.Field>
;(Form as any).Field = FormField