require "net/http"

# Sends one HTTPS request to the Auth0 tenant with short timeouts and no retry.
module Auth0Http
  # Auth0 could not be reached or did not answer in time.
  class Unavailable < StandardError; end

  TIMEOUT = 2

  def self.request(issuer, method, path, body: nil, token: nil, timeout: TIMEOUT)
    uri = URI.join(issuer, path)
    request = method.new(uri)
    request["Authorization"] = "Bearer #{token}" if token
    if body
      request["Content-Type"] = "application/json"
      request.body = JSON.generate(body)
    end
    Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: timeout,
      read_timeout: timeout, write_timeout: timeout, max_retries: 0) { |http| http.request(request) }
  rescue IOError, SystemCallError, SocketError, Timeout::Error, OpenSSL::SSL::SSLError,
      Net::HTTPBadResponse, Net::ProtocolError => error
    # The message can hold no request data, so it is safe to log.
    raise Unavailable, error.class.name, cause: nil
  end
end
