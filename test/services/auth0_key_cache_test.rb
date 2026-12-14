require "test_helper"

class Auth0KeyCacheTest < ActiveSupport::TestCase
  test "cached lookups return while an hourly refresh is blocked and survive its failure" do
    cache = Auth0KeyCache.send(:new)
    now = 1000
    refresh_started = Queue.new
    finish_refresh = Queue.new
    key = AuthenticatedRequests::KEY.public_key
    download = lambda do |_issuer|
      if now == 1000
        { "cached" => key }
      else
        refresh_started << Thread.current
        finish_refresh.pop
        raise IOError, "JWKS offline"
      end
    end
    cache.define_singleton_method(:monotonic_now) { now }
    cache.define_singleton_method(:download) { |issuer| download.call(issuer) }
    lookup = ->(kid) { cache.fetch(issuer: AuthenticatedRequests::ISSUER, kid: kid) }

    assert_same key, lookup.call("cached")
    now += Auth0KeyCache::REFRESH_INTERVAL
    Timeout.timeout(3) do
      assert_same key, lookup.call("cached")
      background = refresh_started.pop
      assert_same key, lookup.call("cached")
      finish_refresh << true
      background.join
    end

    assert_same key, lookup.call("cached")
    error = assert_raises(ApplicationError) { lookup.call("unknown") }
    assert_equal "authentication_unavailable", error.code
    assert refresh_started.empty?
  ensure
    finish_refresh << true
  end
end
