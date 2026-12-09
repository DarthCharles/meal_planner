# Typelizer writes one TypeScript type per serializer in app/serializers into
# the client, where it is imported as `@api/types`. It runs in development
# (on the first request after boot and whenever a serializer changes) or when
# TYPELIZER=1; `bin/rails typelizer:types:refresh` regenerates every file.
Typelizer.configure do |config|
  config.output_dir = Rails.root.join("client/src/api/types")
  config.types_import_path = "."
  config.prefer_double_quotes = true
end
