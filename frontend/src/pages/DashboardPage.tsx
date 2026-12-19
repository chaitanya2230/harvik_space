/** Dashboard page for harvik_space. */

import React from "react"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

function DashboardPage() {
  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">
          <span className="text-primary">harvik_space</span> Dashboard
        </h1>

        {/* Welcome message */}
        <Alert variant="success">
          <strong>Welcome to harvik_space!</strong> You are successfully logged in.
        </Alert>

        {/* User profile summary */}
        <Alert variant="info">
          <strong>Profile:</strong> Employee account active
        </Alert>

        {/* Upcoming meetings (placeholder) */}
        <Alert variant="secondary">
          <strong>Upcoming meetings:</strong> No upcoming meetings scheduled
        </Alert>

        {/* Recent conversations (placeholder) */}
        <Alert variant="secondary">
          <strong>Recent conversations:</strong> No recent conversations
        </Alert>

        {/* Quick actions */}
        <div className="mt-8">
          <h4 className="text-lg font-medium mb-4">Quick Actions</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Button>Schedule Meeting</Button>
            <Button>Start Chat</Button>
            <Button>File Share</Button>
            <Button>Settings</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage