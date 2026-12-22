require "test_helper"

class AppOriginTest < ActiveSupport::TestCase
  test "accepts origins as browsers send them" do
    ["https://comal.example.com", "https://192.168.1.73:5173", "https://[::1]:8443",
      "http://127.0.0.1:5173", "http://localhost"].each do |origin|
      assert AppOrigin.valid?(origin), origin
    end
  end

  test "refuses values no browser sends as Origin" do
    ["https://Comal.example.com", "HTTPS://comal.example.com", "https://user@comal.example.com",
      "https://user:secret@comal.example.com", "https://comal.example.com:443", "http://localhost:80",
      "https://comal.example.com/", "https://comal.example.com?x=1", "http://comal.example.com", ""].each do |origin|
      assert_not AppOrigin.valid?(origin), origin
    end
  end
end
