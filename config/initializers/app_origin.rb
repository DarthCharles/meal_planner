require Rails.root.join("lib/app_origin").to_s

unless AppOrigin.valid?(Rails.application.config.x.app_origin)
  raise "APP_ORIGIN must be an HTTPS origin, or HTTP on localhost or 127.0.0.1, as browsers send it: " \
    "lowercase, without user info, a default port, or a trailing slash"
end
