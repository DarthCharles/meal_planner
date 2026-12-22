# Rails signs people in through Auth0 and manages their logins.
settings = Rails.application.config.x.auth0
credentials = Rails.application.credentials
%i[issuer client_id client_secret management_client_id management_client_secret database_connection].each do |key|
  settings[key] = ENV["AUTH0_#{key.upcase}"].presence || credentials.dig(:auth0, key).presence
end
settings.database_connection ||= "Username-Password-Authentication"

if settings.issuer && !settings.issuer.end_with?("/")
  raise "AUTH0_ISSUER must end with a trailing slash"
end

required = %i[issuer client_id client_secret]
required += %i[management_client_id management_client_secret] if Rails.env.production?
missing = required.select { |key| settings[key].blank? }
if missing.any?
  message = "Missing Auth0 configuration: #{missing.map { |key| "AUTH0_#{key.upcase}" }.join(', ')}"
  raise message if Rails.env.production?
  Rails.logger.warn("#{message}. Signing in requires it.") if Rails.env.development?
end
