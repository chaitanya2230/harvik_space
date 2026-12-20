import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import { UserProfile } from "@/lib/api"

export interface AuthState {
  isAuthenticated: boolean
  token: string | null
  user: UserProfile | null
}

const storedToken = typeof window !== "undefined" ? localStorage.getItem("access_token") : null

const initialState: AuthState = {
  isAuthenticated: Boolean(storedToken),
  token: storedToken,
  user: null,
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    login: (state, action: PayloadAction<{ token: string; user: UserProfile }>) => {
      state.isAuthenticated = true
      state.token = action.payload.token
      state.user = action.payload.user
      if (typeof window !== "undefined") {
        localStorage.setItem("access_token", action.payload.token)
      }
    },
    setUser: (state, action: PayloadAction<UserProfile>) => {
      state.user = action.payload
      state.isAuthenticated = Boolean(state.token)
    },
    logout: (state) => {
      state.isAuthenticated = false
      state.token = null
      state.user = null
      if (typeof window !== "undefined") {
        localStorage.removeItem("access_token")
      }
    },
  },
})

export const { login, setUser, logout } = authSlice.actions
export default authSlice.reducer
