import { useNavigate } from "react-router-dom";

function SellerLanding() {
  const navigate = useNavigate();

  const storedUser = localStorage.getItem("user");
  const user = storedUser ? JSON.parse(storedUser) : null;

  const handleStartSelling = () => {
    // Not logged in
    if (!user) {
      navigate("/login");
      return;
    }

    // Logged-in seller
    if (user.role === "seller") {
      navigate("/seller-dashboard");
      return;
    }

    // Logged-in buyer
    if (user.role === "buyer") {
      navigate("/login");
      return;
    }
  };

  return (
    <div className="seller-landing-page">

      {/* =========================================
          HERO
      ========================================= */}

      <section className="seller-landing-hero">

        <div className="seller-landing-hero-content">

          <p className="seller-small-text">
            SELL ON KLOSET
          </p>

          <h1>
            Give your clothes
            <br />
            <span>a second life.</span>
          </h1>

          <p className="seller-hero-description">
            Sell the clothes you no longer wear and
            connect them with someone who will love them.
          </p>

          <button
            className="seller-start-button"
            onClick={handleStartSelling}
          >
            Start Selling →
          </button>

        </div>

      </section>


      {/* =========================================
          HOW IT WORKS
      ========================================= */}

      <section className="seller-how-section">

        <div className="seller-section-heading">

          <p className="seller-small-text">
            SIMPLE & EASY
          </p>

          <h2>
            How selling works
          </h2>

          <p>
            Listing your pre-loved clothes on KLOSET
            only takes a few simple steps.
          </p>

        </div>


        <div className="seller-steps">

          {/* STEP 1 */}

          <div className="seller-step">

            <span className="seller-step-number">
              01
            </span>

            <h3>
              List your item
            </h3>

            <p>
              Add photos and information about the
              clothes you want to sell.
            </p>

          </div>


          {/* STEP 2 */}

          <div className="seller-step">

            <span className="seller-step-number">
              02
            </span>

            <h3>
              Set your price
            </h3>

            <p>
              Choose a fair price for your pre-loved
              fashion item.
            </p>

          </div>


          {/* STEP 3 */}

          <div className="seller-step">

            <span className="seller-step-number">
              03
            </span>

            <h3>
              Connect with buyers
            </h3>

            <p>
              Your item gets discovered by buyers
              looking for something special.
            </p>

          </div>

        </div>

      </section>


      {/* =========================================
          WHY SELL
      ========================================= */}

      <section className="seller-benefits-section">

        <div className="seller-benefits-content">

          <div>

            <p className="seller-small-text">
              WHY SELL ON KLOSET?
            </p>

            <h2>
              Your clothes deserve
              <br />
              another chance.
            </h2>

          </div>


          <div className="seller-benefits-list">

            <div className="seller-benefit">

              <span>
                ♡
              </span>

              <div>

                <h3>
                  Give clothes a second life
                </h3>

                <p>
                  Keep wearable clothes in use and
                  reduce unnecessary textile waste.
                </p>

              </div>

            </div>


            <div className="seller-benefit">

              <span>
                ✦
              </span>

              <div>

                <h3>
                  Earn from what you own
                </h3>

                <p>
                  Turn clothes you no longer wear
                  into extra income.
                </p>

              </div>

            </div>


            <div className="seller-benefit">

              <span>
                ↗
              </span>

              <div>

                <h3>
                  Reach buyers around Nepal
                </h3>

                <p>
                  Put your pre-loved fashion in front
                  of people looking for their next find.
                </p>

              </div>

            </div>

          </div>

        </div>

      </section>


      {/* =========================================
          SELLER CTA
      ========================================= */}

      <section className="seller-final-cta">

        <p className="seller-small-text">
          READY TO SELL?
        </p>

        <h2>
          Start with your
          <br />
          first listing.
        </h2>

        <button
          className="seller-final-button"
          onClick={handleStartSelling}
        >
          Start Selling →
        </button>

        {!user && (
          <p className="seller-login-text">
            Already have an account?{" "}
            <button
              onClick={() => navigate("/login")}
            >
              Login
            </button>
          </p>
        )}

      </section>

    </div>
  );
}

export default SellerLanding;