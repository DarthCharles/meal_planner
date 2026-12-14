# Rack::Cors handles preflights before Rails.
allowed_origins = []
if Rails.env.development? || Rails.env.test?
  allowed_origins << %r{\Ahttp://(?:localhost|127\.0\.0\.1):\d+\z}
  allowed_origins << ENV["DEV_CLIENT_ORIGIN"] if ENV["DEV_CLIENT_ORIGIN"].present?
elsif Rails.env.production?
  allowed_origins << (ENV["CLIENT_ORIGIN"].presence || raise("Missing CLIENT_ORIGIN in production"))
end

raise "CORS requires explicit client origins" if allowed_origins.include?("*")

Rails.application.config.middleware.insert_before 0, Rack::Cors do
  if allowed_origins.any?
    allow do
      origins(*allowed_origins)
      resource "*", headers: :any, expose: ["ETag"],
        methods: [:get, :post, :put, :patch, :delete, :options, :head]
    end
  end
end
