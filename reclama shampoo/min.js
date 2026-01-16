// Google Pay integration (TEST environment)
// This script initializes the PaymentsClient, checks availability, and
// renders the official Google Pay button into the #container element.

const container = document.getElementById('container');

// Minimal configuration objects from Google Pay docs (for testing only)
const baseRequest = {
  apiVersion: 2,
  apiVersionMinor: 0
};

const allowedCardNetworks = ['VISA', 'MASTERCARD'];
const allowedCardAuthMethods = ['PAN_ONLY', 'CRYPTOGRAM_3DS'];

const tokenizationSpecification = {
  type: 'PAYMENT_GATEWAY',
  parameters: {
    // Use the 'example' gateway for testing. Replace with your gateway in production.
    gateway: 'example',
    gatewayMerchantId: 'exampleGatewayMerchantId'
  }
};

const baseCardPaymentMethod = {
  type: 'CARD',
  parameters: {
    allowedAuthMethods: allowedCardAuthMethods,
    allowedCardNetworks: allowedCardNetworks
  }
};

const cardPaymentMethod = Object.assign({}, baseCardPaymentMethod, {
  tokenizationSpecification: tokenizationSpecification
});

let paymentsClient = null;

function getGooglePaymentsClient() {
  if (!paymentsClient) {
    paymentsClient = new google.payments.api.PaymentsClient({ environment: 'TEST' });
  }
  return paymentsClient;
}

function getIsReadyToPayRequest() {
  const isReadyToPayRequest = Object.assign({}, baseRequest);
  isReadyToPayRequest.allowedPaymentMethods = [baseCardPaymentMethod];
  return isReadyToPayRequest;
}

function getPaymentDataRequest() {
  const paymentDataRequest = Object.assign({}, baseRequest);
  paymentDataRequest.allowedPaymentMethods = [cardPaymentMethod];
  paymentDataRequest.transactionInfo = {
    totalPriceStatus: 'FINAL',
    totalPrice: '1.00',
    currencyCode: 'USD',
    countryCode: 'US'
  };
  paymentDataRequest.merchantInfo = {
    // A merchant ID is required for production. Use a placeholder for TEST.
    merchantId: '01234567890123456789',
    merchantName: 'Example Merchant'
  };
  return paymentDataRequest;
}

function onGooglePayClicked() {
  const paymentsClient = getGooglePaymentsClient();
  const paymentDataRequest = getPaymentDataRequest();
  paymentsClient.loadPaymentData(paymentDataRequest)
    .then(function(paymentData) {
      // handle the response - here we just log it
      console.log('Payment data returned:', paymentData);
      // In production: send paymentData.paymentMethodData.tokenizationData to your server
    })
    .catch(function(err) {
      console.error('loadPaymentData failed', err);
    });
}

// Check if Google Pay is available and then create the button
function initGooglePay() {
  const paymentsClient = getGooglePaymentsClient();
  paymentsClient.isReadyToPay(getIsReadyToPayRequest())
    .then(function(response) {
      if (response.result) {
        // Create and add the Google Pay button
        const button = paymentsClient.createButton({
          onClick: onGooglePayClicked,
          // Optional styling
          buttonColor: 'default',
          buttonType: 'pay'
        });
        container.appendChild(button);
      } else {
        // Fallback: show a regular button or message
        const fallback = document.createElement('button');
        fallback.textContent = 'Google Pay not available';
        fallback.disabled = true;
        container.appendChild(fallback);
      }
    })
    .catch(function(err) {
      console.error('isReadyToPay error', err);
    });
}

// Wait until the Google Pay library has loaded
if (window.google && window.google.payments && window.google.payments.api) {
  initGooglePay();
} else {
  // If the external script hasn't loaded yet, wait for it.
  window.addEventListener('load', function() {
    if (window.google && window.google.payments && window.google.payments.api) {
      initGooglePay();
    } else {
      console.error('Google Pay JS library not available. Make sure https://pay.google.com/gp/p/js/pay.js is loaded.');
    }
  });
}

// -----------------------------
// Apple Pay integration (client-side)
// -----------------------------
// This code will render an Apple Pay button into #apple-pay-container when
// Apple Pay is available. It starts an ApplePaySession and expects a server
// endpoint at POST /validate-merchant that accepts { validationURL } and
// returns the merchant session JSON from Apple. Implement that endpoint on
// your server (merchant validation requires your merchant certificate).

function setupApplePay() {
  const appleContainer = document.getElementById('apple-pay-container');
  if (!appleContainer) return;

  if (window.ApplePaySession && ApplePaySession.canMakePayments) {
    // canMakePayments may return a Promise in some browsers
    Promise.resolve(ApplePaySession.canMakePayments())
      .then(function(canMakePayments) {
        if (!canMakePayments) {
          // No Apple Pay available on this device/account
          const note = document.createElement('div');
          note.textContent = 'Apple Pay not available';
          note.className = 'apple-pay-fallback';
          appleContainer.appendChild(note);
          return;
        }

        // Create visible button
        const btn = document.createElement('button');
        btn.id = 'apple-pay-button';
        // Use the native appearance where supported
        btn.className = 'apple-pay-btn';
        // Add accessible label
        btn.setAttribute('aria-label', 'Buy with Apple Pay');
        btn.addEventListener('click', onApplePayClicked);

        appleContainer.appendChild(btn);
      })
      .catch(function(err) {
        console.error('ApplePay canMakePayments error', err);
      });
  } else {
    // ApplePaySession not supported
    const note = document.createElement('div');
    note.textContent = 'Apple Pay not supported in this browser';
    note.className = 'apple-pay-fallback';
    appleContainer.appendChild(note);
  }
}

function onApplePayClicked() {
  // Example payment request. Adjust amounts, country/currency, and line items.
  const paymentRequest = {
    countryCode: 'US',
    currencyCode: 'USD',
    supportedNetworks: ['visa', 'masterCard'],
    merchantCapabilities: ['supports3DS'],
    total: {
      label: 'Example Merchant',
      type: 'final',
      amount: '1.00'
    }
  };

  try {
    const session = new ApplePaySession(3, paymentRequest);

    session.onvalidatemerchant = function(event) {
      // Send validationURL to your server which must call Apple's merchant validation
      fetch('/validate-merchant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ validationURL: event.validationURL })
      })
        .then(function(response) { return response.json(); })
        .then(function(merchantSession) {
          session.completeMerchantValidation(merchantSession);
        })
        .catch(function(err) {
          console.error('Merchant validation failed', err);
          session.abort();
        });
    };

    session.onpaymentauthorized = function(event) {
      // In production, send event.payment.token to your server to process the payment
      console.log('Apple Pay payment authorized:', event.payment);

      // For demo, finish with success. Use STATUS_FAILURE or STATUS_UNKNOWN when appropriate.
      session.completePayment(ApplePaySession.STATUS_SUCCESS);
    };

    session.begin();
  } catch (e) {
    console.error('Apple Pay session failed to start', e);
  }
}

// Initialize Apple Pay after DOM load
if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setupApplePay();
} else {
  window.addEventListener('DOMContentLoaded', setupApplePay);
}