# Assertions on the error envelope `{"error": {"code", "fields"?, "details"?}}`.
module ErrorAssertions
  # Asserts the status and code and returns the error object.
  def assert_error(status, code, message = nil)
    assert_response status, message
    error = response.parsed_body.fetch("error")
    assert_equal code, error.fetch("code"), message
    error
  end

  # Asserts a 422 `validation_failed` whose `fields[key]` holds `field_code`.
  def assert_field_error(key, field_code, message = nil)
    error = assert_error(:unprocessable_content, "validation_failed", message)
    assert_includes error.fetch("fields").fetch(key).pluck("code"), field_code, message
    error
  end
end

ActiveSupport.on_load(:action_dispatch_integration_test) { include ErrorAssertions }
