/** Dashboard page for harvik_space. */

import React from "react"
import { Container, Row, Col } from "react-bootstrap"
import Alert from "react-bootstrap/Alert"
import Spinner from "react-bootstrap/Spinner"

function DashboardPage() {
  return (
    <Container>
      <Row>
        <Col md={8} lg={6} className="mx-auto py-8">
          <h1 className="text-3xl font-bold text-center mb-6">
            <span className="text-primary">harvik_space</span>
            Dashboard
          </h1>

          {/* Welcome message */}
          <Alert variant="success" dismissible fade>
            <strong>Welcome to harvik_space!</strong> You are successfully logged in.
          </Alert>

          {/* User profile summary */}
          <Alert variant="info" dismissible fade>
            <strong>Profile:</strong> Employee account active
          </Alert>

          {/* Upcoming meetings (placeholder) */}
          <Alert variant="secondary" dismissible fade>
            <strong>Upcoming meetings:</strong> No upcoming meetings scheduled
          </Alert>

          {/* Recent conversations (placeholder) */}
          <Alert variant="secondary" dismissible fade>
            <strong>Recent conversations:</strong> No recent conversations
          </Alert>

          {/* Quick actions */}
          <div className="mt-6">
            <h4 className="text-lg font-medium mb-3">Quick Actions</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Button>Schedule Meeting</Button>
              </div>
              <div>
                <Button>Start Chat</Button>
              </div>
              <div>
                <Button>File Share</Button>
              </div>
              <div>
                <Button>Settings</Button>
              </div>
            </div>
          </div>
        </Col>
      </Row>
    </Container>
  )
}

export default DashboardPage