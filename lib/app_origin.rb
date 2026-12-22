# Whether APP_ORIGIN is written the way browsers send `Origin`, which Rails
# compares exactly: lowercase, without user info or the scheme's default port.
# The session cookie needs HTTPS everywhere except on this computer.
module AppOrigin
  FORMAT = %r{\A(?:https://(?:[a-z0-9_.-]+|\[[0-9a-f:.]+\])|(?<http>http://(?:localhost|127\.0\.0\.1)))(?::(?<port>[1-9][0-9]{0,4}))?\z}

  def self.valid?(value)
    match = FORMAT.match(value)
    !match.nil? && match[:port] != (match[:http] ? "80" : "443")
  end
end
