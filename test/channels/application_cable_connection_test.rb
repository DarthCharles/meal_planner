require "test_helper"

class ApplicationCableConnectionTest < ActionCable::Connection::TestCase
  tests ApplicationCable::Connection

  test "rejects connections" do
    assert_reject_connection { connect }
  end
end
