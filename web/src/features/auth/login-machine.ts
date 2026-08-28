export type LoginStep =
  | "login"
  | "register"
  | "verify"
  | "forgot-email"
  | "forgot-verify"
  | "forgot-reset"
  | "complete-oauth"

export type LoginField =
  | "identifier"
  | "username"
  | "email"
  | "password"
  | "newPassword"
  | "otpCode"

type LoginFieldErrors = Partial<Record<LoginField, string>>

interface LoginState {
  step: LoginStep
  values: Record<LoginField, string>
  fieldErrors: LoginFieldErrors
  generalError: string | null
  googlePending: boolean
}

type LoginAction =
  | { type: "field-changed"; field: LoginField; value: string }
  | { type: "step-changed"; step: LoginStep }
  | { type: "submit-attempted"; fieldErrors: LoginFieldErrors }
  | { type: "submit-failed"; message: string }
  | {
      type: "oauth-continuation-detected"
      email: string
      username: string | null
    }
  | { type: "google-started" }
  | { type: "google-failed"; message: string }

export const OTP_LENGTH = 6

const MINIMUM_PASSWORD_LENGTH = 8

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const INITIAL_LOGIN_STATE: LoginState = {
  step: "login",
  values: {
    identifier: "",
    username: "",
    email: "",
    password: "",
    newPassword: "",
    otpCode: "",
  },
  fieldErrors: {},
  generalError: null,
  googlePending: false,
}

export function loginReducer(
  state: LoginState,
  action: LoginAction
): LoginState {
  switch (action.type) {
    case "field-changed": {
      const values = { ...state.values }
      values[action.field] = action.value
      return { ...state, values }
    }
    case "step-changed":
      return {
        ...state,
        step: action.step,
        values: { ...state.values, otpCode: "" },
        fieldErrors: {},
        generalError: null,
      }
    case "submit-attempted": {
      const invalid = Object.keys(action.fieldErrors).length > 0
      return {
        ...state,
        fieldErrors: action.fieldErrors,
        generalError: invalid ? state.generalError : null,
      }
    }
    case "submit-failed":
      return { ...state, generalError: action.message }
    case "oauth-continuation-detected":
      return {
        ...state,
        step: "complete-oauth",
        values: {
          ...state.values,
          email: action.email,
          username: action.username ?? state.values.username,
        },
        fieldErrors: {},
        generalError: null,
      }
    case "google-started":
      return { ...state, googlePending: true }
    case "google-failed":
      return { ...state, googlePending: false, generalError: action.message }
    default: {
      const unhandled: never = action
      throw new Error(`Unhandled login action ${JSON.stringify(unhandled)}`)
    }
  }
}

type FieldMessage = readonly [field: LoginField, message: string | undefined]

function collectFieldErrors(
  messages: readonly FieldMessage[]
): LoginFieldErrors {
  const fieldErrors: LoginFieldErrors = {}
  for (const [field, message] of messages) {
    if (message !== undefined) fieldErrors[field] = message
  }
  return fieldErrors
}

function requiredMessage(value: string): string | undefined {
  return value.trim().length === 0 ? "Required" : undefined
}

function emailMessage(email: string): string | undefined {
  const trimmed = email.trim()
  if (trimmed.length === 0) return "Required"
  if (!EMAIL_PATTERN.test(trimmed)) return "Enter a valid email address"
  return undefined
}

function passwordMessage(password: string): string | undefined {
  if (password.length === 0) return "Required"
  if (password.length < MINIMUM_PASSWORD_LENGTH) {
    return `Password must be at least ${MINIMUM_PASSWORD_LENGTH} characters`
  }
  return undefined
}

function otpMessage(otpCode: string): string | undefined {
  return otpCode.length < OTP_LENGTH
    ? `Enter the ${OTP_LENGTH}-digit code`
    : undefined
}

export function validateLoginStep(state: LoginState): LoginFieldErrors {
  const { values } = state
  switch (state.step) {
    case "login":
      return collectFieldErrors([
        ["identifier", requiredMessage(values.identifier)],
        ["password", passwordMessage(values.password)],
      ])
    case "register":
      return collectFieldErrors([
        ["username", requiredMessage(values.username)],
        ["email", emailMessage(values.email)],
        ["password", passwordMessage(values.password)],
      ])
    case "verify":
    case "forgot-verify":
      return collectFieldErrors([["otpCode", otpMessage(values.otpCode)]])
    case "forgot-email":
      return collectFieldErrors([["email", emailMessage(values.email)]])
    case "forgot-reset":
      return collectFieldErrors([
        ["newPassword", passwordMessage(values.newPassword)],
      ])
    case "complete-oauth":
      return collectFieldErrors([
        ["username", requiredMessage(values.username)],
      ])
    default: {
      const unhandled: never = state.step
      throw new Error(`Unhandled login step ${String(unhandled)}`)
    }
  }
}
