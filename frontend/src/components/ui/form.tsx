import * as React from "react"

type FormProps = React.FormHTMLAttributes<HTMLFormElement>

const BaseForm = React.forwardRef<HTMLFormElement, FormProps>(
  ({ className, ...props }, ref) => {
    return <form ref={ref} className={className} {...props} />
  }
)
BaseForm.displayName = "Form"

interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode
}

export const FormField: React.FC<FormFieldProps> = ({ className, children, ...props }) => {
  return (
    <div className={`mb-4 ${className || ""}`} {...props}>
      {children}
    </div>
  )
}
FormField.displayName = "FormField"

export const Form = Object.assign(BaseForm, { Field: FormField })
