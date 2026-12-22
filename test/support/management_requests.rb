require "net/http"

# Queues Auth0 HTTP responses and fails a test that sends an unexpected request.
module ManagementRequests
  TOKEN_RESPONSE = { access_token: "management-token", expires_in: 3600 }.freeze
  TICKET_URL = "https://tenant.example.test/lo/reset?ticket=example"

  def expect_management(method, path, status, body = nil, &verify)
    management_requests << [method, path, status, body, verify]
  end

  def expect_management_token
    expect_management "POST", "/oauth/token", Net::HTTPOK, TOKEN_RESPONSE do |body|
      settings = AuthenticatedRequests::SETTINGS
      assert_equal({ "grant_type" => "client_credentials", "client_id" => settings.management_client_id,
        "client_secret" => settings.management_client_secret, "audience" => "#{settings.issuer}api/v2/" }, body)
    end
  end

  def expect_password_link(subject, url: TICKET_URL, status: Net::HTTPCreated, &before_response)
    expect_management "POST", "/api/v2/tickets/password-change", status, { ticket: url } do |body|
      assert_equal({
        "user_id" => subject, "ttl_sec" => 86_400, "mark_email_as_verified" => true,
        "client_id" => AuthenticatedRequests::CLIENT_ID
      }, body)
      before_response&.call
    end
  end

  def expect_delete_login(subject, status: Net::HTTPNoContent, &before_response)
    expect_management("DELETE", "/api/v2/users/#{URI.encode_uri_component(subject)}", status, &before_response)
  end

  def expect_block_login(subject, blocked, status: Net::HTTPOK)
    expect_management "PATCH", "/api/v2/users/#{URI.encode_uri_component(subject)}", status do |body|
      assert_equal({ "blocked" => blocked }, body)
    end
  end

  private

  def management_requests = @management_requests ||= []

  def get_management_response(request)
    expected = management_requests.shift
    assert expected, "Unexpected Management API request: #{request.method} #{request.path}"
    method, path, status, body, verify = expected
    assert_equal [method, path], [request.method, request.path]
    assert_equal "Bearer management-token", request["Authorization"] unless path == "/oauth/token"
    verify&.call(request.body && JSON.parse(request.body))
    raise status if status < Exception

    status.new("1.1", Net::HTTPResponse::CODE_TO_OBJ.key(status), "").tap do |response|
      response.instance_variable_set(:@read, true)
      response.body = body.to_json if body
    end
  end
end
